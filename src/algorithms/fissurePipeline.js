/**
 * algorithms/fissurePipeline.js — Phase 2 Fissure Segmentation, Line Extraction & Metrics Pipeline
 *
 * Authoritative Python v37 reference:
 *   `_execute_fissure_detection` lines 2779–3087 and `update_stats_display` lines 878–968
 *   (`microquadrat_analyzer - ridge detection_v37.py`)
 *
 * Scope (Phase 2):
 *   - Stages A–D: Tone-specific segmentation & mask fusion
 *   - Stage E: Distance transform, connected-component filtering, per-patch line extraction
 *   - Stage F: Tone auto-detection flag (Mixed mode)
 *   - Stage G: Fissure skeleton rasterisation & overlap map
 *   - Stage H: V-index calculation (using Zhang-Suen thinning JS replacement for cv2.ximgproc.thinning)
 *   - Stage I: Final fissure mask smoothing & de-islanding
 *   - Per-fissure & aggregate fissure measurements
 *
 * Out of scope for Phase 2 (handled in later phases):
 *   - Ridge/side classification (Stage J)
 *   - Ridge line extraction & X-index (Stage K)
 *   - 3D side geometry & full ecological indices beyond V-index (Stage L)
 *
 * @module algorithms/fissurePipeline
 */

import {
  clamp,
  countNonZeroUint8,
  matToUint8Array,
  rgbaToBgrMat,
  roundTo,
  smoothAndDeislandMask,
} from './cvUtils.js';
import { FISSURE_TONES, runToneSegmentation } from './segmentation.js';
import { tracePatchLine } from './lineExtraction.js';
import { thinningZhangSuen } from './thinning.js';
import { classifyRidgeAndSide, extractRidgeTopsAndXIndex } from './ridgeSideClassify.js';
import { USE_V50_PIPELINE } from '../../js/config/line_settings.js';
import { runFissurePipelineV50 } from '../../js/pipeline/analysis_v50.js';

const VALID_TONES = new Set(Object.values(FISSURE_TONES));

/**
 * Draw a global line polyline onto a CV_8UC1 Mat.
 * Matches Python `pts_cv = np.int32([line])` (truncation toward zero).
 *
 * @param {any} cv
 * @param {any} mat
 * @param {Array<[number, number]>} line
 * @param {number} colorVal
 * @param {number} thickness
 */
function _drawGlobalPolyline(cv, mat, line, colorVal, thickness) {
  if (line.length < 2) return;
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
 * Compute V-index (fissure branch points excluding X-crossings) from
 * rasterised fissure skeleton and overlap map (lines 3052–3079).
 *
 * @param {any} cv
 * @param {Uint8Array} visSkeletonData - width*height (0/255)
 * @param {Uint16Array} skelMap - width*height pass counter
 * @param {number} width
 * @param {number} height
 * @param {boolean} [useZhangSuen=true]
 * @returns {number} vIndex
 */
export function computeVIndex(cv, visSkeletonData, skelMap, width, height, useZhangSuen = true) {
  const thin = useZhangSuen
    ? thinningZhangSuen(visSkeletonData, width, height)
    : visSkeletonData;

  const branchNoXMat = cv.Mat.zeros(height, width, cv.CV_8UC1);
  const branchNoXData = branchNoXMat.data;

  // Count 8-connected neighbors for each foreground skeleton pixel.
  // Note: uses zero-bounded edges (avoids wrap-around artifacts of np.roll on border pixels).
  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    const yStart = Math.max(0, y - 1);
    const yEnd = Math.min(height - 1, y + 1);

    for (let x = 0; x < width; x++) {
      const idx = rowOff + x;
      if (thin[idx] === 0) continue;

      let nbCount = 0;
      const xStart = Math.max(0, x - 1);
      const xEnd = Math.min(width - 1, x + 1);
      for (let ny = yStart; ny <= yEnd; ny++) {
        const nRow = ny * width;
        for (let nx = xStart; nx <= xEnd; nx++) {
          if (nx === x && ny === y) continue;
          if (thin[nRow + nx] > 0) nbCount++;
        }
      }

      if (nbCount >= 3 && skelMap[idx] <= 1) {
        branchNoXData[idx] = 255;
      }
    }
  }

  const labels = new cv.Mat();
  const stats = new cv.Mat();
  const centroids = new cv.Mat();
  try {
    const numV = cv.connectedComponentsWithStats(branchNoXMat, labels, stats, centroids, 8, cv.CV_32S);
    const sData = stats.data32S;
    let vIndexCount = 0;
    for (let vi = 1; vi < numV; vi++) {
      if (sData[vi * 5 + cv.CC_STAT_AREA] >= 3) {
        vIndexCount++;
      }
    }
    return vIndexCount;
  } finally {
    branchNoXMat.delete();
    labels.delete();
    stats.delete();
    centroids.delete();
  }
}

/**
 * Run the Phase 2 scientific fissure pipeline on an RGBA image buffer.
 *
 * @param {any} cv - Initialized OpenCV.js instance
 * @param {{ data: Uint8ClampedArray|Uint8Array, width: number, height: number }} imageInput
 * @param {{
 *   pxPerCm: number,
 *   fissureTone: string,
 *   kernelCm?: number,
 *   minAreaCm2?: number,
 *   minLineLengthCm?: number,
 *   includeIntermediateMasks?: boolean,
 *   useZhangSuenThinning?: boolean,
 * }} params
 * @param {(info: { stage: string, percent: number, messageKey: string }) => void} [onProgress]
 * @returns {{
 *   width: number,
 *   height: number,
 *   fissureMask: Uint8Array,
 *   fissureSkeleton: Uint8Array,
 *   intermediateMasks: {
 *     dark: Uint8Array|null,
 *     reddishBrown: Uint8Array|null,
 *     light: Uint8Array|null,
 *     fused: Uint8Array|null,
 *   },
 *   fissureMetrics: Array<object>,
 *   fissureBottomPts: Record<number, Array<Array<[number, number]>>>,
 *   vIndex: number,
 *   reddishBrownDetected: boolean,
 *   summary: object,
 *   paramsUsed: object,
 *   timingMs: number,
 * }}
 */
export function runFissurePipeline(cv, imageInput, params, onProgress = null) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const report = (stage, percent, messageKey) => {
    if (typeof onProgress === 'function') {
      onProgress({ stage, percent, messageKey });
    }
  };

  if (!cv || typeof cv.Mat !== 'function') {
    throw new Error('OpenCV.js is not initialized.');
  }
  if (!imageInput || !imageInput.data || !imageInput.width || !imageInput.height) {
    throw new Error('Invalid image input buffer.');
  }

  const { width, height, data } = imageInput;
  const pxPerCm = Number(params?.pxPerCm);
  if (!Number.isFinite(pxPerCm) || pxPerCm <= 0) {
    throw new Error('Calibrated scale (px/cm > 0) is required for quantitative analysis.');
  }

  const useV50 = params?.useV50 ?? USE_V50_PIPELINE;
  if (useV50) {
    return runFissurePipelineV50(cv, imageInput, params, onProgress);
  }

  const fissureTone = params?.fissureTone;
  if (!VALID_TONES.has(fissureTone)) {
    throw new Error(`Invalid or missing fissure tone: "${fissureTone || ''}".`);
  }

  const kernelCm = Number.isFinite(Number(params?.kernelCm)) ? Number(params.kernelCm) : 0.05;
  const minAreaCm2 = Number.isFinite(Number(params?.minAreaCm2)) ? Number(params.minAreaCm2) : 0.15;
  const minLineLengthCm = Number.isFinite(Number(params?.minLineLengthCm)) ? Number(params.minLineLengthCm) : 0.05;
  const analyzeSides = Boolean(params?.analyzeSides);
  const includeIntermediateMasks = params?.includeIntermediateMasks !== false;
  const useZhangSuenThinning = params?.useZhangSuenThinning !== false;

  report('segmentation', 10, 'progress.segmentation');

  const bgrMat = rgbaToBgrMat(cv, data, width, height);
  let labMat = null;
  let fusedMat = null;
  let distMat = null;
  let ccLabels = null;
  let ccStats = null;
  let ccCentroids = null;
  let filteredMaskMat = null;
  let visSkeletonMat = null;
  let tempSkelMat = null;
  let finalMaskMat = null;
  let ridgeMaskMat = null;
  let sideMaskMat = null;

  try {
    // Stages A–D: Tone-specific segmentation & fusion
    const segResult = runToneSegmentation(cv, bgrMat, {
      pxPerCm,
      fissureTone,
      kernelCm,
      includeIntermediateMasks,
    });
    labMat = segResult.labMat;
    fusedMat = segResult.fusedMat;
    const intermediateMasks = segResult.intermediateMasks;

    report('components', 40, 'progress.components');

    // Stage E: Distance transform & connected components
    distMat = new cv.Mat();
    cv.distanceTransform(fusedMat, distMat, cv.DIST_L2, 5);
    const distPxData = distMat.data32F;
    const totalPx = width * height;
    const distCmMap = new Float32Array(totalPx);
    for (let p = 0; p < totalPx; p++) {
      distCmMap[p] = (distPxData[p] * 2.0) / pxPerCm;
    }

    const minAreaPx = minAreaCm2 * (pxPerCm * pxPerCm);
    const minLenPx = Math.max(6, Math.round(minLineLengthCm * pxPerCm));

    ccLabels = new cv.Mat();
    ccStats = new cv.Mat();
    ccCentroids = new cv.Mat();
    const numLabels = cv.connectedComponentsWithStats(fusedMat, ccLabels, ccStats, ccCentroids, 8, cv.CV_32S);

    filteredMaskMat = cv.Mat.zeros(height, width, cv.CV_8UC1);
    const filteredData = filteredMaskMat.data;
    const labelsData = ccLabels.data32S;
    const statsData = ccStats.data32S;
    const centroidsData = ccCentroids.data64F;

    /** @type {Array<Array<[number, number]>>} */
    const allBottomsGlobal = [];
    /** @type {Array<object>} */
    const fissureMetrics = [];
    /** @type {Record<number, Array<Array<[number, number]>>>} */
    const fissureBottomPts = {};
    let fissureId = 1;

    report('fissureBottoms', 55, 'progress.fissureBottoms');

    for (let i = 1; i < numLabels; i++) {
      const areaPx = statsData[i * 5 + cv.CC_STAT_AREA];
      if (areaPx < minAreaPx) continue;

      const x = statsData[i * 5 + cv.CC_STAT_LEFT];
      const y = statsData[i * 5 + cv.CC_STAT_TOP];
      const w = statsData[i * 5 + cv.CC_STAT_WIDTH];
      const h = statsData[i * 5 + cv.CC_STAT_HEIGHT];

      const compCrop = new Uint8Array(w * h);
      for (let r = 0; r < h; r++) {
        const srcOff = (y + r) * width + x;
        const dstOff = r * w;
        for (let c = 0; c < w; c++) {
          if (labelsData[srcOff + c] === i) {
            compCrop[dstOff + c] = 255;
          }
        }
      }

      const { segments: lineSegments, angleDeg, aspectRatio } = tracePatchLine(
        cv,
        compCrop,
        w,
        h,
        minLenPx,
      );

      if (!lineSegments || lineSegments.length === 0) continue;

      // Mark surviving component in filteredMask
      for (let r = 0; r < h; r++) {
        const rowOff = (y + r) * width + x;
        for (let c = 0; c < w; c++) {
          if (labelsData[rowOff + c] === i) {
            filteredData[rowOff + c] = 255;
          }
        }
      }

      let bottomLenCm = 0.0;
      const widthsAlongBottom = [];
      /** @type {Array<Array<[number, number]>>} */
      const bottomSegmentsGlobal = [];

      for (const seg of lineSegments) {
        /** @type {Array<[number, number]>} */
        const segGlobal = seg.map((pt) => [pt[0] + x, pt[1] + y]);
        allBottomsGlobal.push(segGlobal);
        bottomSegmentsGlobal.push(segGlobal);

        for (let k = 1; k < segGlobal.length; k++) {
          const segLenPx = Math.hypot(
            segGlobal[k][0] - segGlobal[k - 1][0],
            segGlobal[k][1] - segGlobal[k - 1][1],
          );
          bottomLenCm += segLenPx / pxPerCm;
        }

        for (let k = 0; k < segGlobal.length; k++) {
          const sx = clamp(Math.round(segGlobal[k][0]), 0, width - 1);
          const sy = clamp(Math.round(segGlobal[k][1]), 0, height - 1);
          widthsAlongBottom.push(distCmMap[sy * width + sx]);
        }
      }

      let meanWidthCm = 0.0;
      let maxWidthCm = 0.0;
      if (widthsAlongBottom.length > 0) {
        let sumW = 0.0;
        let mxW = -Infinity;
        for (let k = 0; k < widthsAlongBottom.length; k++) {
          const wVal = widthsAlongBottom[k];
          sumW += wVal;
          if (wVal > mxW) mxW = wVal;
        }
        meanWidthCm = sumW / widthsAlongBottom.length;
        maxWidthCm = mxW;
      }

      const areaCm2 = areaPx / (pxPerCm * pxPerCm);
      const cx = centroidsData[i * 2];
      const cy = centroidsData[i * 2 + 1];

      fissureMetrics.push({
        id: fissureId,
        cx_px: roundTo(cx, 1),
        cy_px: roundTo(cy, 1),
        area_cm2: roundTo(areaCm2, 2),
        length_cm: roundTo(bottomLenCm, 2),
        mean_width_cm: roundTo(meanWidthCm, 2),
        max_width_cm: roundTo(maxWidthCm, 2),
        orientation_deg: roundTo(angleDeg, 1),
        aspect_ratio: roundTo(aspectRatio, 2),
        bbox: { x, y, w, h },
      });
      fissureBottomPts[fissureId] = bottomSegmentsGlobal;
      fissureId++;
    }

    report('skeleton', 80, 'progress.skeleton');

    // Stage F: Reddish-brown auto-detection flag
    let reddishBrownDetected = false;
    if (fissureTone === FISSURE_TONES.REDDISH_BROWN) {
      reddishBrownDetected = true;
    } else if (fissureTone === FISSURE_TONES.LIGHT || fissureTone === FISSURE_TONES.DARK) {
      reddishBrownDetected = false;
    } else {
      const bgrData = bgrMat.data;
      let sumB = 0;
      let sumG = 0;
      let sumR = 0;
      let count = 0;
      for (let p = 0; p < totalPx; p++) {
        if (filteredData[p] > 0) {
          const idx = p * 3;
          sumB += bgrData[idx];
          sumG += bgrData[idx + 1];
          sumR += bgrData[idx + 2];
          count++;
        }
      }
      if (count > 0) {
        const meanB = sumB / count;
        const meanG = sumG / count;
        const meanR = sumR / count;
        reddishBrownDetected = meanR > meanG * 1.05 && meanG > meanB && meanR > 55;
      }
    }

    // Stage G: Fissure bottom rasterisation & overlap map
    const lineThickPx = Math.max(2, Math.round(pxPerCm * 0.07));
    visSkeletonMat = cv.Mat.zeros(height, width, cv.CV_8UC1);
    tempSkelMat = cv.Mat.zeros(height, width, cv.CV_8UC1);
    const skelMap = new Uint16Array(totalPx);
    const zeroScalar = new cv.Scalar(0);

    for (const line of allBottomsGlobal) {
      _drawGlobalPolyline(cv, visSkeletonMat, line, 255, lineThickPx);
      tempSkelMat.setTo(zeroScalar);
      _drawGlobalPolyline(cv, tempSkelMat, line, 1, 1);
      const tData = tempSkelMat.data;
      for (let p = 0; p < totalPx; p++) {
        skelMap[p] += tData[p];
      }
    }

    // Stage H: V-index
    const vIndex = computeVIndex(
      cv,
      visSkeletonMat.data,
      skelMap,
      width,
      height,
      useZhangSuenThinning,
    );

    report('smoothing', 90, 'progress.smoothing');

    // Stage I: Final fissure mask smoothing & de-islanding
    const smoothRadius = Math.max(3, Math.round(pxPerCm * 0.15));
    finalMaskMat = smoothAndDeislandMask(cv, filteredMaskMat, minAreaPx, smoothRadius);

    // Stage J: Ridge & Side Classification
    report('ridgeSide', 93, 'progress.ridgeSide');
    const ridgeSideResult = classifyRidgeAndSide(cv, bgrMat, labMat, finalMaskMat, {
      pxPerCm,
      minAreaPx,
      smoothRadius,
      analyzeSides,
    });
    ridgeMaskMat = ridgeSideResult.ridgeMaskMat;
    sideMaskMat = ridgeSideResult.sideMaskMat;

    // Stage K: Ridge Top Tracing & X-Index
    report('ridgeTops', 96, 'progress.ridgeTops');
    const {
      ridgeSkeleton,
      ridgeSkelMap,
      ridgeTopPtsList,
      xIndex,
    } = extractRidgeTopsAndXIndex(cv, ridgeMaskMat, {
      minAreaPx,
      minLenPx,
      lineThickPx,
    });

    const ridgeMask = matToUint8Array(ridgeMaskMat);
    const sideMask = matToUint8Array(sideMaskMat);

    // Summary measurements matching Python update_stats_display (lines 888–975)
    const imgAreaCm2 = (height * width) / (pxPerCm * pxPerCm);
    const imgAreaM2 = imgAreaCm2 / 10000.0;
    const totalFissures = fissureMetrics.length;
    let totalFissureAreaCm2 = 0.0;
    let totalFissureLengthCm = 0.0;
    let sumMeanWidth = 0.0;
    let vertCount = 0;

    for (const m of fissureMetrics) {
      totalFissureAreaCm2 += m.area_cm2;
      totalFissureLengthCm += m.length_cm;
      sumMeanWidth += m.mean_width_cm;
      if (m.orientation_deg >= 45.0 && m.orientation_deg <= 135.0) {
        vertCount++;
      }
    }

    const meanFissureLengthCm = totalFissures > 0 ? totalFissureLengthCm / totalFissures : 0.0;
    const fissureCoveragePct = imgAreaCm2 > 0 ? (totalFissureAreaCm2 / imgAreaCm2) * 100.0 : 0.0;
    const meanFissureWidthCm = totalFissures > 0 ? sumMeanWidth / totalFissures : 0.0;
    const verticalOrientationRatioPct = totalFissures > 0 ? (vertCount / totalFissures) * 100.0 : 0.0;
    const fissureCountPerM2 = imgAreaM2 > 0 ? totalFissures / imgAreaM2 : 0.0;
    const vIndexPerM2 = imgAreaM2 > 0 ? vIndex / imgAreaM2 : 0.0;

    const ridgeAreaCm2 = countNonZeroUint8(ridgeMask) / (pxPerCm * pxPerCm);
    const ridgeCoveragePct = imgAreaCm2 > 0 ? (ridgeAreaCm2 / imgAreaCm2) * 100.0 : 0.0;
    const sideAreaCm2 = countNonZeroUint8(sideMask) / (pxPerCm * pxPerCm);
    const sideCoveragePct = imgAreaCm2 > 0 ? (sideAreaCm2 / imgAreaCm2) * 100.0 : 0.0;
    const xIndexPerM2 = imgAreaM2 > 0 ? xIndex / imgAreaM2 : 0.0;

    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    report('done', 100, 'progress.complete');

    return {
      width,
      height,
      fissureMask: matToUint8Array(finalMaskMat),
      fissureSkeleton: matToUint8Array(visSkeletonMat),
      ridgeMask,
      sideMask,
      ridgeSkeleton,
      ridgeSkelMap,
      ridgeTopPtsList,
      intermediateMasks,
      fissureMetrics,
      fissureBottomPts,
      vIndex,
      xIndex,
      reddishBrownDetected,
      summary: {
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
        vIndexPerM2,
        ridgeAreaCm2,
        ridgeCoveragePct,
        sideAreaCm2,
        sideCoveragePct,
        xIndex,
        xIndexPerM2,
      },
      paramsUsed: {
        pxPerCm,
        fissureTone,
        kernelCm,
        minAreaCm2,
        minLineLengthCm,
        analyzeSides,
      },
      timingMs: Math.round(t1 - t0),
    };
  } finally {
    bgrMat.delete();
    if (labMat) labMat.delete();
    if (fusedMat) fusedMat.delete();
    if (distMat) distMat.delete();
    if (ccLabels) ccLabels.delete();
    if (ccStats) ccStats.delete();
    if (ccCentroids) ccCentroids.delete();
    if (filteredMaskMat) filteredMaskMat.delete();
    if (visSkeletonMat) visSkeletonMat.delete();
    if (tempSkelMat) tempSkelMat.delete();
    if (finalMaskMat) finalMaskMat.delete();
    if (ridgeMaskMat) ridgeMaskMat.delete();
    if (sideMaskMat) sideMaskMat.delete();
  }
}
