/**
 * js/pipeline/analysis_v50.js — W7 v50 Fissure & Ridge Analysis Pipeline
 *
 * Exact port of `_execute_fissure_detection` (lines 3636–4110),
 * `_make_fissure_record` (lines 3384–3422), and
 * `_refresh_fissure_spines_after_islands` (lines 3424–3473)
 * from `microquadrat_analyzer_-_ridge_detection_v50.py`.
 *
 * @module pipeline/analysis_v50
 */

import {
  BORDER_SMOOTHING_CM,
  SPINE_BRANCH_ELONGATION,
  SPINE_BRANCH_SEARCH_PIXELS,
  SPINE_CENTER_POWER,
  SPINE_FRAME_EXIT_MIN_CM,
  SPINE_FRAME_HUG_RATIO,
  SPINE_FRAME_TOL_PX,
  SPINE_JUNCTION_MERGE_CM,
  SPINE_MAX_BRANCHES,
  SPINE_MAX_FRAME_ARMS,
  SPINE_V_EXCLUDES_X,
  SPINE_VX_SHOW_RADIUS_CM,
  SPINE_X_TOLERANCE_CM,
} from '../config/line_settings.js';
import { tracePatchLine } from '../algorithms/line_extraction.js';
import { patchVxItems } from '../algorithms/vx_counting.js';
import {
  fissureFootprint,
  reclassifySideIslands,
  smoothClassBorders,
} from '../algorithms/area_rules.js';
import {
  clamp,
  countNonZeroUint8,
  matToUint8Array,
  rgbaToBgrMat,
  smoothAndDeislandMask,
} from '../../src/algorithms/cvUtils.js';
import { warmChannels, recoverCrosscuts } from '../v53/relief.js';
import { refineChannels, refineWalls } from '../v53/channels.js';
import { FISSURE_TONES, runToneSegmentation } from '../../src/algorithms/segmentation.js';
import { classifyRidgeAndSide } from '../../src/algorithms/ridgeSideClassify.js';

import { combinedMasks, closeAxial, recoverLightBands } from '../v53/combined.js';
const VALID_TONES = new Set(Object.values(FISSURE_TONES));

/**
 * Python 3 round-half-to-even (`round(x)` and `round(x, digits)`).
 *
 * @param {number} x
 * @param {number} [digits=0]
 * @returns {number}
 */
export function pyRound(x, digits = 0) {
  if (!Number.isFinite(x)) return x;
  if (digits === 0) {
    const n = Math.floor(x);
    const diff = x - n;
    if (diff > 0.5) return n + 1;
    if (diff < 0.5) return n;
    return (n % 2 === 0) ? n : n + 1;
  }
  const factor = Math.pow(10, digits);
  const scaled = x * factor;
  const n = Math.floor(scaled);
  const diff = scaled - n;
  let rounded;
  if (diff > 0.5) rounded = n + 1;
  else if (diff < 0.5) rounded = n;
  else rounded = (n % 2 === 0) ? n : n + 1;
  return rounded / factor;
}

/**
 * Collect the 13 line/border settings with optional overrides.
 *
 * @param {object|null} [overrides=null]
 * @returns {object}
 */
export function resolveLineSettings(overrides = null) {
  return {
    SPINE_MAX_BRANCHES: overrides?.SPINE_MAX_BRANCHES ?? SPINE_MAX_BRANCHES,
    SPINE_BRANCH_ELONGATION: overrides?.SPINE_BRANCH_ELONGATION ?? SPINE_BRANCH_ELONGATION,
    SPINE_BRANCH_SEARCH_PIXELS: overrides?.SPINE_BRANCH_SEARCH_PIXELS ?? SPINE_BRANCH_SEARCH_PIXELS,
    SPINE_CENTER_POWER: overrides?.SPINE_CENTER_POWER ?? SPINE_CENTER_POWER,
    SPINE_FRAME_TOL_PX: overrides?.SPINE_FRAME_TOL_PX ?? SPINE_FRAME_TOL_PX,
    SPINE_FRAME_HUG_RATIO: overrides?.SPINE_FRAME_HUG_RATIO ?? SPINE_FRAME_HUG_RATIO,
    SPINE_FRAME_EXIT_MIN_CM: overrides?.SPINE_FRAME_EXIT_MIN_CM ?? SPINE_FRAME_EXIT_MIN_CM,
    SPINE_MAX_FRAME_ARMS: overrides?.SPINE_MAX_FRAME_ARMS ?? SPINE_MAX_FRAME_ARMS,
    SPINE_X_TOLERANCE_CM: overrides?.SPINE_X_TOLERANCE_CM ?? SPINE_X_TOLERANCE_CM,
    SPINE_V_EXCLUDES_X: overrides?.SPINE_V_EXCLUDES_X ?? SPINE_V_EXCLUDES_X,
    SPINE_JUNCTION_MERGE_CM: overrides?.SPINE_JUNCTION_MERGE_CM ?? SPINE_JUNCTION_MERGE_CM,
    SPINE_VX_SHOW_RADIUS_CM: overrides?.SPINE_VX_SHOW_RADIUS_CM ?? SPINE_VX_SHOW_RADIUS_CM,
    BORDER_SMOOTHING_CM: overrides?.BORDER_SMOOTHING_CM ?? BORDER_SMOOTHING_CM,
  };
}

/**
 * Draw a global polyline onto a CV_8UC1 Mat (truncating coordinates with Math.trunc).
 *
 * @param {any} cv
 * @param {any} mat
 * @param {Array<[number, number]>} line
 * @param {number} colorVal
 * @param {number} thickness
 */
function _drawGlobalPolyline(cv, mat, line, colorVal, thickness) {
  if (!line || line.length < 2) return;
  const coords = new Int32Array(line.length * 2);
  for (let i = 0; i < line.length; i++) {
    coords[i * 2] = Math.trunc(line[i][0]);
    coords[i * 2 + 1] = Math.trunc(line[i][1]);
  }
  const ptsMat = cv.matFromArray(line.length, 1, cv.CV_32SC2, coords);
  const ptsVec = new cv.MatVector();
  ptsVec.push_back(ptsMat);
  try {
    cv.polylines(mat, ptsVec, false, new cv.Scalar(colorVal), thickness);
  } finally {
    ptsVec.delete();
    ptsMat.delete();
  }
}

/**
 * Compute `dist_cm_map = distanceTransform(mask, DIST_L2, 5) * 2.0 / pxcm`.
 *
 * @param {any} cv
 * @param {Uint8Array} maskData
 * @param {number} width
 * @param {number} height
 * @param {number} pxPerCm
 * @returns {Float32Array}
 */
function _computeDistCmMap(cv, maskData, width, height, pxPerCm) {
  const mat = cv.matFromArray(height, width, cv.CV_8UC1, maskData);
  const distMat = new cv.Mat();
  try {
    cv.distanceTransform(mat, distMat, cv.DIST_L2, 5);
    const raw = distMat.data32F;
    const out = new Float32Array(raw.length);
    const scale = 2.0 / pxPerCm;
    for (let i = 0; i < raw.length; i++) {
      out[i] = raw[i] * scale;
    }
    return out;
  } finally {
    mat.delete();
    distMat.delete();
  }
}

/**
 * Port of Python `_make_fissure_record` (lines 3384–3422).
 *
 * @param {any} cv
 * @param {Uint8Array} compCrop - cw * ch (0/255)
 * @param {number} cw
 * @param {number} ch
 * @param {number} x
 * @param {number} y
 * @param {number} areaPx
 * @param {[number, number]} centroid
 * @param {Float32Array} distCmMap
 * @param {number} imgW
 * @param {number} imgH
 * @param {number} pxcm
 * @param {number} minLenPx
 * @param {object} settings
 * @returns {{ metrics: object, segsGlobal: Array<Array<[number, number]>>, bottomSegments: Array<Array<[number, number]>>, segLenPx: number }|null}
 */
export function makeFissureRecord(
  cv,
  compCrop,
  cw,
  ch,
  x,
  y,
  areaPx,
  centroid,
  distCmMap,
  imgW,
  imgH,
  pxcm,
  minLenPx,
  settings,
) {
  const { segments, angleDeg, aspectRatio } = tracePatchLine(
    cv,
    compCrop,
    cw,
    ch,
    minLenPx,
    [x, y, imgW, imgH],
    pxcm,
    settings,
  );
  if (!segments || segments.length === 0) {
    return null;
  }

  let bottomLenCm = 0.0;
  let segLenPx = 0.0;
  /** @type {number[]} */
  const widthsAlongBottom = [];
  /** @type {Array<Array<[number, number]>>} */
  const segsGlobal = [];
  /** @type {Array<Array<[number, number]>>} */
  const bottomSegments = [];

  for (const seg of segments) {
    /** @type {Array<[number, number]>} */
    const sg = new Array(seg.length);
    /** @type {Array<[number, number]>} */
    const sp = new Array(seg.length);
    for (let i = 0; i < seg.length; i++) {
      const gx = seg[i][0] + x;
      const gy = seg[i][1] + y;
      sg[i] = [gx, gy];
      sp[i] = [gx, gy];
    }
    segsGlobal.push(sg);
    bottomSegments.push(sp);

    for (let i = 1; i < sg.length; i++) {
      const sl = Math.hypot(sg[i][0] - sg[i - 1][0], sg[i][1] - sg[i - 1][1]);
      bottomLenCm += sl / pxcm;
      segLenPx += sl;
    }

    for (let i = 0; i < sg.length; i++) {
      const ix = clamp(pyRound(sg[i][0]), 0, imgW - 1);
      const iy = clamp(pyRound(sg[i][1]), 0, imgH - 1);
      widthsAlongBottom.push(distCmMap[iy * imgW + ix]);
    }
  }

  let meanWidthCm = 0.0;
  let maxWidthCm = 0.0;
  if (widthsAlongBottom.length > 0) {
    let sumW = 0.0;
    for (let i = 0; i < widthsAlongBottom.length; i++) {
      const wv = widthsAlongBottom[i];
      sumW += wv;
      if (wv > maxWidthCm) maxWidthCm = wv;
    }
    meanWidthCm = sumW / widthsAlongBottom.length;
  }

  const areaCm2 = areaPx / (pxcm * pxcm);
  const [cx, cy] = centroid;

  const metrics = {
    id: 0,
    cx_px: pyRound(cx, 1),
    cy_px: pyRound(cy, 1),
    area_cm2: pyRound(areaCm2, 2),
    length_cm: pyRound(bottomLenCm, 2),
    mean_width_cm: pyRound(meanWidthCm, 2),
    max_width_cm: pyRound(maxWidthCm, 2),
    orientation_deg: pyRound(angleDeg, 1),
    aspect_ratio: pyRound(aspectRatio, 2),
  };

  return { metrics, segsGlobal, bottomSegments, segLenPx };
}

/**
 * Port of Python `_refresh_fissure_spines_after_islands` (lines 3424–3473).
 *
 * @param {any} cv
 * @param {{
 *   fissureMask: Uint8Array,
 *   fissureMetrics: Array<object>,
 *   fissureBottomPts: Record<number, Array<Array<[number, number]>>>,
 *   fissureSkeleton: Uint8Array,
 * }} stateObj
 * @param {Uint8Array|null} maskBefore - null when retracing all final components
 * @param {Int32Array|null} labels0
 * @param {Record<number, [number, number, number, number, number]>} fissureSrc
 * @param {number} minAreaPx
 * @param {number} minLenPx
 * @param {number} lineThickPx
 * @param {number} imgW
 * @param {number} imgH
 * @param {number} pxcm
 * @param {object} settings
 */
export function refreshFissureBottomsAfterIslands(
  cv,
  stateObj,
  maskBefore,
  labels0,
  fissureSrc,
  minAreaPx,
  minLenPx,
  lineThickPx,
  imgW,
  imgH,
  pxcm,
  settings,
) {
  const total = imgW * imgH;
  const fmU8 = new Uint8Array(total);
  let hasAdded = false;
  for (let i = 0; i < total; i++) {
    if (stateObj.fissureMask[i] > 0) {
      fmU8[i] = 255;
      if (!maskBefore || maskBefore[i] === 0) hasAdded = true;
    }
  }
  if (!hasAdded) return;

  const fmMat = cv.matFromArray(imgH, imgW, cv.CV_8UC1, fmU8);
  const labMat = new cv.Mat();
  const statsMat = new cv.Mat();
  const centMat = new cv.Mat();

  try {
    const n = cv.connectedComponentsWithStats(fmMat, labMat, statsMat, centMat, 8, cv.CV_32S);
    const lab = labMat.data32S;
    // OpenCV allocations may detach every existing WASM view. Snapshot the
    // small component tables and reacquire label views inside each iteration.
    const stats = statsMat.data32S.slice();
    const cents = centMat.data64F.slice();

    const affectedSet = new Set();
    if (!maskBefore) {
      for (let k = 1; k < n; k++) affectedSet.add(k);
    } else for (let i = 0; i < total; i++) {
      if (fmU8[i] > 0 && maskBefore[i] === 0) {
        const lbl = lab[i];
        if (lbl > 0) affectedSet.add(lbl);
      }
    }
    if (affectedSet.size === 0) return;
    const affected = Array.from(affectedSet).sort((a, b) => a - b);

    /** @type {Array<{ metrics: object, segs: Array<Array<[number, number]>> }>} */
    const keep = [];
    for (const m of stateObj.fissureMetrics) {
      const [srcLabel, x, y, w, h] = fissureSrc[m.id];
      let touched = false;
      for (let yy = y; yy < y + h && !touched; yy++) {
        const rowOff = yy * imgW;
        for (let xx = x; xx < x + w; xx++) {
          if (labels0[rowOff + xx] === srcLabel && affectedSet.has(lab[rowOff + xx])) {
            touched = true;
            break;
          }
        }
      }
      if (!touched) {
        keep.push({ metrics: m, segs: stateObj.fissureBottomPts[m.id] });
      }
    }

    // On a complete retrace, sub-threshold remnants of smoothing must not
    // survive as red pixels with no measurable bottom.
    const measured = maskBefore ? null : new Uint8Array(n);
    const distNewCm = _computeDistCmMap(cv, fmU8, imgW, imgH, pxcm);
    for (const k of affected) {
      const lab = labMat.data32S;
      const areaPx = stats[k * 5 + cv.CC_STAT_AREA];
      if (areaPx < minAreaPx) continue;
      const x = stats[k * 5 + cv.CC_STAT_LEFT];
      const y = stats[k * 5 + cv.CC_STAT_TOP];
      const w = stats[k * 5 + cv.CC_STAT_WIDTH];
      const h = stats[k * 5 + cv.CC_STAT_HEIGHT];

      const compCrop = new Uint8Array(w * h);
      for (let yy = 0; yy < h; yy++) {
        const srcRow = (y + yy) * imgW + x;
        const dstRow = yy * w;
        for (let xx = 0; xx < w; xx++) {
          if (lab[srcRow + xx] === k) compCrop[dstRow + xx] = 255;
        }
      }

      const centroid = /** @type {[number, number]} */ ([cents[k * 2], cents[k * 2 + 1]]);
      const rec = makeFissureRecord(
        cv,
        compCrop,
        w,
        h,
        x,
        y,
        areaPx,
        centroid,
        distNewCm,
        imgW,
        imgH,
        pxcm,
        minLenPx,
        settings,
      );
      if (rec !== null) {
        if (measured) measured[k] = 1;
        keep.push({ metrics: rec.metrics, segs: rec.bottomSegments });
      }
    }

    if (measured) {
      const ids = labMat.data32S;
      for (let i = 0; i < total; i++) {
        if (ids[i] && !measured[ids[i]]) {
          stateObj.fissureMask[i] = 0;
          stateObj.ridgeMask[i] = 255;
        }
      }
    }
    stateObj.fissureMetrics = [];
    stateObj.fissureBottomPts = {};
    const visMat = cv.Mat.zeros(imgH, imgW, cv.CV_8UC1);
    try {
      for (let idx = 0; idx < keep.length; idx++) {
        const newId = idx + 1;
        const { metrics, segs } = keep[idx];
        metrics.id = newId;
        stateObj.fissureMetrics.push(metrics);
        stateObj.fissureBottomPts[newId] = segs;
        for (const seg of segs) {
          _drawGlobalPolyline(cv, visMat, seg, 255, lineThickPx);
        }
      }
      stateObj.fissureSkeleton = matToUint8Array(visMat);
    } finally {
      visMat.delete();
    }
  } finally {
    fmMat.delete();
    labMat.delete();
    statsMat.delete();
    centMat.delete();
  }
}

/**
 * Stage 1 of v50 pipeline: tone segmentation, fissure bottoms, and fissure mask smoothing.
 *
 * @param {any} cv
 * @param {{ data: Uint8ClampedArray|Uint8Array, width: number, height: number }} imageInput
 * @param {object} params
 * @param {Function} [onProgress]
 * @returns {object}
 */
export function runSegmentationAndFissures(cv, imageInput, params, onProgress) {
  const { data, width, height } = imageInput;
  const {
    pxPerCm,
    fissureTone,
    kernelCm = 0.05,
    minAreaCm2 = 0.15,
    minLineLengthCm = 0.05,
    settings: settingsOverride = null,
  } = params || {};

  if (!pxPerCm || pxPerCm <= 0) {
    throw new Error('Calibration scale (pxPerCm) must be a positive number.');
  }
  if (!fissureTone || !VALID_TONES.has(fissureTone)) {
    throw new Error(`Invalid fissure tone "${fissureTone}".`);
  }

  const settings = resolveLineSettings(settingsOverride);
  const refine = !!params.refineLines;
  if (refine) settings.refineLines = true;
  const bgrMat = rgbaToBgrMat(cv, data, width, height);
  let labMat = null;
  let fusedMat = null;

  try {
    onProgress?.({ stage: 'segmentation', percent: 10, messageKey: 'progress.segmentation' });
    const mixed = fissureTone === FISSURE_TONES.MIXED;
    const combined = refine && (mixed || fissureTone === FISSURE_TONES.REDDISH_BROWN)
      ? combinedMasks(cv, imageInput, params, mixed) : null;
    const segRes = combined ?? runToneSegmentation(cv, bgrMat, {
      pxPerCm,
      fissureTone,
      kernelCm,
      includeIntermediateMasks: false,
      refineMixed: refine,
      retainToneMasks: !params.v53,
      round: params.v53 ? pyRound : undefined,
    });
    fusedMat = segRes.fusedMat;
    labMat = segRes.labMat ?? new cv.Mat();
    if (refine && fissureTone === FISSURE_TONES.LIGHT) {
      closeAxial(cv, fusedMat, fusedMat, pxPerCm / 10, 4);
      recoverLightBands(cv, bgrMat, fusedMat, pxPerCm);
    }
    const checkRelief = refine && params.v53 && !params.refineChannels;
    let adjusted = checkRelief && fissureTone === FISSURE_TONES.LIGHT &&
      warmChannels(cv, imageInput, fusedMat, pxPerCm/10);
    if (refine && params.refineChannels)
      refineChannels(cv, imageInput, fusedMat, pxPerCm/10, fissureTone === FISSURE_TONES.LIGHT, mixed);
    const intermediateMasks = segRes.intermediateMasks;

    const cleanedMaskData = matToUint8Array(fusedMat);
    if (params.v53 && cleanedMaskData.every(Boolean)) return {bgrMat,labMat,status:"mask_saturated"};
    const distCmMap = refine ? null : _computeDistCmMap(cv, cleanedMaskData, width, height, pxPerCm);

    const minAreaPx = minAreaCm2 * (pxPerCm * pxPerCm);
    const minLenPx = Math.max(6, pyRound(minLineLengthCm * pxPerCm));

    onProgress?.({ stage: 'components', percent: 25, messageKey: 'progress.components' });
    const labelsMat = new cv.Mat();
    const statsMat = new cv.Mat();
    const centroidsMat = new cv.Mat();
    const filteredMaskData = refine ? cleanedMaskData : new Uint8Array(width * height);

    /** @type {Array<object>} */
    const fissureMetrics = [];
    /** @type {Record<number, Array<Array<[number, number]>>>} */
    const fissureBottomPts = {};
    /** @type {Record<number, [number, number, number, number, number]>} */
    const fissureSrc = {};
    /** @type {Array<Array<[number, number]>>} */
    const allBottomsGlobal = [];

    let labels0;
    try {
      // The refined pipeline applies the minimum area during smoothAndDeislandMask and
      // labels once the partition is final. No provisional paths are needed.
      const numLabels = refine ? 0 :
        cv.connectedComponentsWithStats(fusedMat, labelsMat, statsMat, centroidsMat, 8, cv.CV_32S);
      labels0 = refine ? null : new Int32Array(labelsMat.data32S);
      const statsData = refine ? null : statsMat.data32S.slice();
      const centData = refine ? null : centroidsMat.data64F.slice();

      let fissureId = 1;
      for (let i = 1; i < numLabels; i++) {
        const areaPx = statsData[i * 5 + cv.CC_STAT_AREA];
        if (areaPx < minAreaPx) continue;

        const x = statsData[i * 5 + cv.CC_STAT_LEFT];
        const y = statsData[i * 5 + cv.CC_STAT_TOP];
        const cw = statsData[i * 5 + cv.CC_STAT_WIDTH];
        const ch = statsData[i * 5 + cv.CC_STAT_HEIGHT];

        const compCrop = new Uint8Array(cw * ch);
        for (let yy = 0; yy < ch; yy++) {
          const srcRow = (y + yy) * width + x;
          const dstRow = yy * cw;
          for (let xx = 0; xx < cw; xx++) {
            if (labels0[srcRow + xx] === i) compCrop[dstRow + xx] = 255;
          }
        }

        const centroid = /** @type {[number, number]} */ ([centData[i * 2], centData[i * 2 + 1]]);
        const rec = makeFissureRecord(
          cv,
          compCrop,
          cw,
          ch,
          x,
          y,
          areaPx,
          centroid,
          distCmMap,
          width,
          height,
          pxPerCm,
          minLenPx,
          settings,
        );
        if (rec === null) continue;

        for (let yy = 0; yy < ch; yy++) {
          const srcRow = (y + yy) * width + x;
          const dstRow = yy * cw;
          for (let xx = 0; xx < cw; xx++) {
            if (compCrop[dstRow + xx] > 0) filteredMaskData[srcRow + xx] = 255;
          }
        }

        rec.metrics.id = fissureId;
        fissureMetrics.push(rec.metrics);
        fissureBottomPts[fissureId] = rec.bottomSegments;
        fissureSrc[fissureId] = [i, x, y, cw, ch];
        for (const sg of rec.segsGlobal) allBottomsGlobal.push(sg);
        fissureId++;
      }
    } finally {
      labelsMat.delete();
      statsMat.delete();
      centroidsMat.delete();
    }

    // Tone auto-detection flag
    let reddishBrownDetected = false;
    if (combined || fissureTone === FISSURE_TONES.REDDISH_BROWN) {
      reddishBrownDetected = true;
    } else if (fissureTone === FISSURE_TONES.LIGHT || fissureTone === FISSURE_TONES.DARK) {
      reddishBrownDetected = false;
    } else {
      const bgrData = bgrMat.data;
      let fisPx = 0;
      let sumB = 0;
      let sumG = 0;
      let sumR = 0;
      for (let p = 0; p < filteredMaskData.length; p++) {
        if (filteredMaskData[p] > 0) {
          fisPx++;
          sumB += bgrData[p * 3];
          sumG += bgrData[p * 3 + 1];
          sumR += bgrData[p * 3 + 2];
        }
      }
      if (fisPx > 0) {
        const mb = sumB / fisPx;
        const mg = sumG / fisPx;
        const mr = sumR / fisPx;
        reddishBrownDetected = mr > mg * 1.05 && mg > mb && mr > 55;
      }
    }

    const lineThickPx = Math.max(2, pyRound(pxPerCm * 0.07));
    const visSkelMat = refine ? null : cv.Mat.zeros(height, width, cv.CV_8UC1);
    let fissureSkeleton;
    try {
      for (const sg of allBottomsGlobal) {
        _drawGlobalPolyline(cv, visSkelMat, sg, 255, lineThickPx);
      }
      fissureSkeleton = refine ? null : matToUint8Array(visSkelMat);
    } finally {
      visSkelMat?.delete();
    }

    onProgress?.({ stage: 'smoothing', percent: 55, messageKey: 'progress.smoothing' });
    const smoothRadius = Math.max(3, pyRound(pxPerCm * 0.15));
    const filteredMat = cv.matFromArray(height, width, cv.CV_8UC1, filteredMaskData);
    let smoothedFissureMat;
    let fissureMask;
    try {
      smoothedFissureMat = smoothAndDeislandMask(cv, filteredMat, minAreaPx, smoothRadius);
      fissureMask = matToUint8Array(smoothedFissureMat);
      if (checkRelief && (mixed || fissureTone === FISSURE_TONES.DARK))
        adjusted = recoverCrosscuts(cv, imageInput, fissureMask, pxPerCm/10);
    } finally {
      filteredMat.delete();
      smoothedFissureMat?.delete();
    }

    return {
      bgrMat,
      labMat,
      adjusted, v53: params.v53, gain: segRes.gain, refine, combinedSides: segRes.sides,
      width,
      height,
      pxPerCm,
      minAreaPx,
      minLenPx,
      smoothRadius,
      lineThickPx,
      settings,
      fissureMask,
      fissureMaskBeforeIslands: refine ? null : new Uint8Array(fissureMask),
      fissureSkeleton,
      fissureMetrics,
      fissureBottomPts,
      fissureSrc,
      labels0,
      reddishBrownDetected,
      intermediateMasks,
    };
  } catch (err) {
    bgrMat.delete();
    labMat?.delete();
    throw err;
  } finally {
    fusedMat?.delete();
  }
}

/**
 * Stage 3 of v50 pipeline: island rule, line refresh, ridge tops, V/X counting,
 * border smoothing, and summary calculation.
 *
 * @param {any} cv
 * @param {object} stage1 - Output from `runSegmentationAndFissures`
 * @param {Uint8Array} ridgeMaskIn
 * @param {Uint8Array} sideMaskIn
 * @param {boolean} analyzeSides
 * @param {Function} [onProgress]
 * @returns {object}
 */
export function runPostRidgeStage(cv, stage1, ridgeMaskIn, sideMaskIn, analyzeSides, onProgress) {
  const {
    width,
    height,
    pxPerCm,
    minAreaPx,
    minLenPx,
    lineThickPx,
    settings,
    fissureMaskBeforeIslands,
    labels0,
    fissureSrc,
  } = stage1;

  const stateObj = {
    fissureMask: new Uint8Array(stage1.fissureMask),
    ridgeMask: new Uint8Array(ridgeMaskIn),
    sideMask: new Uint8Array(sideMaskIn),
    fissureMetrics: stage1.fissureMetrics.map((m) => ({ ...m })),
    fissureBottomPts: { ...stage1.fissureBottomPts },
    fissureSkeleton: new Uint8Array(stage1.fissureSkeleton),
  };

  if (analyzeSides && !stage1.combinedSides && !stage1.preserveChannels) {
    reclassifySideIslands(cv, stateObj.ridgeMask, stateObj.fissureMask, stateObj.sideMask, width, height, 4, stage1.gain);
    if (stage1.v53 && stateObj.fissureMask.every(Boolean)) return {status:"mask_saturated"};
  }
  if (stage1.refine || analyzeSides) {
    refreshFissureBottomsAfterIslands(
      cv,
      stateObj,
      stage1.refine ? null : fissureMaskBeforeIslands,
      labels0,
      fissureSrc,
      minAreaPx,
      minLenPx,
      lineThickPx,
      width,
      height,
      pxPerCm,
      settings,
    );
  }

  // Ridge midline extraction & V/X
  onProgress?.({ stage: 'ridgeTops', percent: 82, messageKey: 'progress.ridgeTops' });
  // The refined pipeline traces the classified, smoothed masks directly. Changing the
  // boundaries again after tracing could strand an entire narrow arm.
  if (stage1.refine && !stateObj.fissureMetrics.length) return { status: 'zero_detected' };
  const borderSmoothingCm = stage1.refine ? 0 : settings.BORDER_SMOOTHING_CM;
  let ridgeForTops = stateObj.ridgeMask;
  if (borderSmoothingCm > 0) {
    const fisFp = fissureFootprint(
      cv,
      stateObj.fissureMask,
      width,
      height,
      stateObj.fissureBottomPts,
      lineThickPx,
      borderSmoothingCm,
      pxPerCm, stage1.v53,
    );
    if (fisFp !== null) {
      ridgeForTops = new Uint8Array(stateObj.ridgeMask);
      for (let i = 0; i < ridgeForTops.length; i++) {
        if (fisFp[i] > 0) ridgeForTops[i] = 0;
      }
    }
  }

  /** @type {Array<Array<[number, number]>>} */
  const ridgeTopPtsList = [];
  let ridgeVTotal = 0;
  let ridgeXTotal = 0;
  /** @type {Array<{ kind: 'V'|'X', points: Array<[number, number]>, arms: Array<Array<[number, number]>> }>} */
  const ridgeVxItems = [];

  const ridgeSkelMat = cv.Mat.zeros(height, width, cv.CV_8UC1);
  let ridgeSkeleton;
  try {
    if (countNonZeroUint8(ridgeForTops) > 0) {
      const rMat = cv.matFromArray(height, width, cv.CV_8UC1, ridgeForTops);
      const rLab = new cv.Mat();
      const rStats = new cv.Mat();
      const rCent = new cv.Mat();
      try {
        const rNum = cv.connectedComponentsWithStats(rMat, rLab, rStats, rCent, 8, cv.CV_32S);
        const stData = rStats.data32S.slice();

        for (let ri = 1; ri < rNum; ri++) {
          const labData = rLab.data32S;
          const rx = stData[ri * 5 + cv.CC_STAT_LEFT];
          const ry = stData[ri * 5 + cv.CC_STAT_TOP];
          const rw = stData[ri * 5 + cv.CC_STAT_WIDTH];
          const rh = stData[ri * 5 + cv.CC_STAT_HEIGHT];
          const ra = stData[ri * 5 + cv.CC_STAT_AREA];
          if (ra < minAreaPx) continue;

          const rc = new Uint8Array(rw * rh);
          for (let yy = 0; yy < rh; yy++) {
            const srcRow = (ry + yy) * width + rx;
            const dstRow = yy * rw;
            for (let xx = 0; xx < rw; xx++) {
              if (labData[srcRow + xx] === ri) rc[dstRow + xx] = 255;
            }
          }

          const { segments: rcSegs } = tracePatchLine(
            cv,
            rc,
            rw,
            rh,
            minLenPx,
            [rx, ry, width, height],
            pxPerCm,
            settings,
          );
          const { nV, nX, records } = patchVxItems(rcSegs, pxPerCm, settings);
          ridgeVTotal += nV;
          ridgeXTotal += nX;

          for (const rec of records) {
            rec.points = rec.points.map(([px, py]) => [px + rx, py + ry]);
            rec.arms = rec.arms.map((arm) => arm.map(([px, py]) => [px + rx, py + ry]));
            ridgeVxItems.push(rec);
          }

          for (const seg of rcSegs) {
            /** @type {Array<[number, number]>} */
            const segG = seg.map(([px, py]) => [px + rx, py + ry]);
            _drawGlobalPolyline(cv, ridgeSkelMat, segG, 255, lineThickPx);
            ridgeTopPtsList.push(segG);
          }
        }
      } finally {
        rMat.delete();
        rLab.delete();
        rStats.delete();
        rCent.delete();
      }
    }
    ridgeSkeleton = matToUint8Array(ridgeSkelMat);
  } finally {
    ridgeSkelMat.delete();
  }

  // Fissure V / X
  let fissVTotal = 0;
  let fissXTotal = 0;
  /** @type {Array<{ kind: 'V'|'X', points: Array<[number, number]>, arms: Array<Array<[number, number]>> }>} */
  const fissVxItems = [];
  for (const segs of Object.values(stateObj.fissureBottomPts)) {
    const { nV, nX, records } = patchVxItems(segs, pxPerCm, settings);
    fissVTotal += nV;
    fissXTotal += nX;
    for (const r of records) fissVxItems.push(r);
  }

  // Numbered vx_records: fissure first, then ridge
  /** @type {Array<{ id: number, cls: 'fissure'|'ridge', kind: 'V'|'X', label: string, points: Array<[number, number]>, arms: Array<Array<[number, number]>> }>} */
  const vxRecords = [];
  for (const [clsName, items] of [
    /** @type {const} */ (['fissure', fissVxItems]),
    /** @type {const} */ (['ridge', ridgeVxItems]),
  ]) {
    const cnt = { V: 0, X: 0 };
    const capCls = clsName.charAt(0).toUpperCase() + clsName.slice(1);
    for (const r of items) {
      cnt[r.kind]++;
      vxRecords.push({
        id: cnt[r.kind],
        cls: clsName,
        kind: r.kind,
        label: `${capCls} ${r.kind} #${cnt[r.kind]}`,
        points: r.points,
        arms: r.arms,
      });
    }
  }

  const vIndexFissure = fissVTotal;
  const xIndexFissure = fissXTotal;
  const vIndexRidge = ridgeVTotal;
  const xIndexRidge = ridgeXTotal;
  const vIndex = vIndexFissure + vIndexRidge;
  const xIndex = xIndexFissure + xIndexRidge;

  // Border smoothing (lines and V/X stay unchanged)
  if (borderSmoothingCm > 0) {
    const smoothed = smoothClassBorders(cv, {
      v53: stage1.v53,
      fissureMask: stateObj.fissureMask,
      ridgeMask: stateObj.ridgeMask,
      sideMask: stateObj.sideMask,
      w: width,
      h: height,
      fissureBottomPts: stateObj.fissureBottomPts,
      ridgeTopPtsList,
      analyzeSides,
      lineThickPx,
      pxcm: pxPerCm,
      borderSmoothingCm,
    });
    stateObj.fissureMask = smoothed.fissureMask;
    stateObj.ridgeMask = smoothed.ridgeMask;
    stateObj.sideMask = smoothed.sideMask;
  }

  // Summary
  const imgAreaCm2 = (width * height) / (pxPerCm * pxPerCm);
  const imgAreaM2 = imgAreaCm2 / 10000.0;
  const totalFissures = stateObj.fissureMetrics.length;
  let totalFissureAreaCm2 = 0.0;
  let totalFissureLengthCm = 0.0;
  let sumMeanWidth = 0.0;
  let vertCount = 0;
  for (const m of stateObj.fissureMetrics) {
    totalFissureAreaCm2 += m.area_cm2;
    totalFissureLengthCm += m.length_cm;
    sumMeanWidth += m.mean_width_cm;
    if (m.orientation_deg >= 45.0 && m.orientation_deg <= 135.0) vertCount++;
  }
  const meanFissureLengthCm = totalFissures > 0 ? totalFissureLengthCm / totalFissures : 0.0;
  const fissureCoveragePct = imgAreaCm2 > 0 ? (totalFissureAreaCm2 / imgAreaCm2) * 100.0 : 0.0;
  const meanFissureWidthCm = totalFissures > 0 ? sumMeanWidth / totalFissures : 0.0;
  const verticalOrientationRatioPct = totalFissures > 0 ? (vertCount / totalFissures) * 100.0 : 0.0;
  const fissureCountPerM2 = imgAreaM2 > 0 ? totalFissures / imgAreaM2 : 0.0;

  const ridgeAreaCm2 = countNonZeroUint8(stateObj.ridgeMask) / (pxPerCm * pxPerCm);
  const ridgeCoveragePct = imgAreaCm2 > 0 ? (ridgeAreaCm2 / imgAreaCm2) * 100.0 : 0.0;
  const sideAreaCm2 = countNonZeroUint8(stateObj.sideMask) / (pxPerCm * pxPerCm);
  const sideCoveragePct = imgAreaCm2 > 0 ? (sideAreaCm2 / imgAreaCm2) * 100.0 : 0.0;

  const summary = {
    imgAreaCm2,
    imgAreaM2,
    totalFissures,
    fissureCountPerM2,
    totalFissureAreaCm2,
    meanFissureLengthCm,
    fissureCoveragePct,
    meanFissureWidthCm,
    verticalOrientationRatioPct,
    vIndex,
    xIndex,
    vIndexFissure,
    xIndexFissure,
    vIndexRidge,
    xIndexRidge,
    vIndexPerM2: imgAreaM2 > 0 ? vIndex / imgAreaM2 : 0.0,
    xIndexPerM2: imgAreaM2 > 0 ? xIndex / imgAreaM2 : 0.0,
    vIndexFissurePerM2: imgAreaM2 > 0 ? vIndexFissure / imgAreaM2 : 0.0,
    xIndexFissurePerM2: imgAreaM2 > 0 ? xIndexFissure / imgAreaM2 : 0.0,
    vIndexRidgePerM2: imgAreaM2 > 0 ? vIndexRidge / imgAreaM2 : 0.0,
    xIndexRidgePerM2: imgAreaM2 > 0 ? xIndexRidge / imgAreaM2 : 0.0,
    ridgeAreaCm2,
    ridgeCoveragePct,
    sideAreaCm2,
    sideCoveragePct,
  };

  return {
    width,
    height,
    fissureMask: stateObj.fissureMask,
    fissureSkeleton: stateObj.fissureSkeleton,
    ridgeMask: stateObj.ridgeMask,
    sideMask: stateObj.sideMask,
    ridgeSkeleton,
    ridgeTopPtsList,
    intermediateMasks: stage1.intermediateMasks,
    fissureMetrics: stateObj.fissureMetrics,
    fissureBottomPts: stateObj.fissureBottomPts,
    vIndex,
    xIndex,
    vIndexFissure,
    xIndexFissure,
    vIndexRidge,
    xIndexRidge,
    vxRecords,
    reddishBrownDetected: stage1.reddishBrownDetected,
    summary,
    analysisVersion: 'v50-web',
    lineSettings: settings,
  };
}

/**
 * Full v50 fissure & ridge pipeline (`_execute_fissure_detection`).
 *
 * @param {any} cv
 * @param {{ data: Uint8ClampedArray|Uint8Array, width: number, height: number }} imageInput
 * @param {object} params
 * @param {Function} [onProgress]
 * @param {{ injectRidgeSide?: { ridgeMask: Uint8Array, sideMask: Uint8Array } }} [options]
 * @returns {object}
 */
export function runFissurePipelineV50(cv, imageInput, params, onProgress, options = {}) {
  const t0 = performance.now();
  const stage1 = runSegmentationAndFissures(cv, imageInput, params, onProgress);

  let ridgeMaskData;
  let sideMaskData;
  const analyzeSides = Boolean(params?.analyzeSides);

  try {
    if (params.v53) {
      if (stage1.status) return {status:stage1.status};
      if (stage1.refine ? !stage1.fissureMask.some(Boolean) : !stage1.fissureMetrics.length) return {status:'zero_detected'};
      if (stage1.fissureMask.every(Boolean)) return {status:'mask_saturated'};
    }
    if (stage1.combinedSides) {
      sideMaskData = stage1.combinedSides;
      ridgeMaskData = new Uint8Array(sideMaskData.length);
      for (let i = 0; i < ridgeMaskData.length; i++) {
        if (stage1.fissureMask[i]) sideMaskData[i] = 0;
        else if (!sideMaskData[i]) ridgeMaskData[i] = 255;
      }
    } else if (options.injectRidgeSide) {
      ridgeMaskData = options.injectRidgeSide.ridgeMask;
      sideMaskData = options.injectRidgeSide.sideMask;
    } else {
      onProgress?.({ stage: 'ridgeSide', percent: 70, messageKey: 'progress.ridgeSide' });
      const fissMat = cv.matFromArray(stage1.height, stage1.width, cv.CV_8UC1, stage1.fissureMask);
      let rMat = null;
      let sMat = null;
      try {
        const rs = classifyRidgeAndSide(cv, stage1.bgrMat, stage1.labMat, fissMat, {
          v53: params.v53,
          gain: stage1.gain,
          pxPerCm: stage1.pxPerCm,
          minAreaPx: stage1.minAreaPx,
          smoothRadius: stage1.smoothRadius,
          analyzeSides,
        });
        rMat = rs.ridgeMaskMat;
        sMat = rs.sideMaskMat;
        ridgeMaskData = matToUint8Array(rMat);
        sideMaskData = matToUint8Array(sMat);
      } finally {
        fissMat.delete();
        rMat?.delete();
        sMat?.delete();
      }
    }
  } finally {
    stage1.bgrMat.delete();
    stage1.labMat.delete();
  }

  if (stage1.refine && params.refineChannels && analyzeSides && !options.injectRidgeSide) {
    refineWalls(cv, imageInput, stage1.fissureMask, ridgeMaskData, sideMaskData, stage1.pxPerCm/10);
    stage1.preserveChannels = true;
  }
  const out = runPostRidgeStage(cv, stage1, ridgeMaskData, sideMaskData, analyzeSides, onProgress);
  if (stage1.adjusted) out.methodRevision = '1.0-r9-relief';
  out.paramsUsed = {
    pxPerCm: stage1.pxPerCm,
    fissureTone: params.fissureTone,
    kernelCm: params.kernelCm ?? 0.05,
    minAreaCm2: params.minAreaCm2 ?? 0.15,
    minLineLengthCm: params.minLineLengthCm ?? 0.05,
    analyzeSides,
  };
  out.timingMs = Math.round(performance.now() - t0);
  onProgress?.({ stage: 'complete', percent: 100, messageKey: 'progress.complete' });
  return out;
}
