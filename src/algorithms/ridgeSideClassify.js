import {correctRidge} from '../../js/v53/colour.js';
/**
 * algorithms/ridgeSideClassify.js — Stage J & Stage K: Ridge/Side Classification,
 * Ridge Top Tracing & X-Index
 *
 * Authoritative Python v37 reference:
 *   `_execute_fissure_detection` lines 3088–3270
 *   (`microquadrat_analyzer - ridge detection_v37.py`)
 *
 * @module algorithms/ridgeSideClassify
 */

import {
  matToUint8Array,
  smoothAndDeislandMask,
} from './cvUtils.js';
import { tracePatchLine } from './lineExtraction.js';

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
 * Normalize `arrData` to [0, 1] using min/max over `maskData > 0` and accumulate
 * `weight * normVal` (or `weight * (1 - normVal)` if `invert` is true) into `ensemble`.
 *
 * Matches Python `_norm01(arr, mask)` (lines 3099–3105) without keeping 6 full
 * Float32Array score maps alive simultaneously.
 *
 * @param {Uint8Array|Float32Array} arrData
 * @param {Uint8Array} maskData
 * @param {Float32Array} ensemble
 * @param {number} weight
 * @param {boolean} [invert=false]
 */
function _accumulateNorm01(arrData, maskData, ensemble, weight, invert = false, float32 = false) {
  const total = arrData.length;
  let vmin = Infinity;
  let vmax = -Infinity;
  let count = 0;

  for (let p = 0; p < total; p++) {
    if (maskData[p] > 0) {
      const v = arrData[p];
      if (v < vmin) vmin = v;
      if (v > vmax) vmax = v;
      count++;
    }
  }

  if (count === 0 || vmax <= vmin) {
    if (invert) {
      for (let p = 0; p < total; p++) {
        ensemble[p] += weight;
      }
    }
    return;
  }

  const invRange = 1.0 / (vmax - vmin);
  for (let p = 0; p < total; p++) {
    let n = float32
      ? Math.fround(Math.fround(arrData[p] - vmin) / Math.fround(vmax - vmin))
      : (arrData[p] - vmin) * invRange;
    if (n < 0.0) n = 0.0;
    else if (n > 1.0) n = 1.0;
    if (invert) n = 1.0 - n;
    ensemble[p] += float32 ? Math.fround(Math.fround(n) * weight) : n * weight;
  }
}

/**
 * Filter 8-connected components of a CV_8UC1 Mat by minimum area.
 * Caller owns the returned Mat and MUST call `.delete()`.
 *
 * @param {any} cv
 * @param {any} maskMat
 * @param {number} minBlobArea
 * @returns {any} CV_8UC1 Mat
 */
function _filterComponentsByMinArea(cv, maskMat, minBlobArea) {
  const rows = maskMat.rows;
  const cols = maskMat.cols;
  const outMat = cv.Mat.zeros(rows, cols, cv.CV_8UC1);
  if (cv.countNonZero(maskMat) === 0) {
    return outMat;
  }

  const labels = new cv.Mat();
  const stats = new cv.Mat();
  const centroids = new cv.Mat();
  try {
    const num = cv.connectedComponentsWithStats(maskMat, labels, stats, centroids, 8, cv.CV_32S);
    const keep = new Uint8Array(num);
    const sData = stats.data32S;
    for (let i = 1; i < num; i++) {
      if (sData[i * 5 + cv.CC_STAT_AREA] >= minBlobArea) {
        keep[i] = 1;
      }
    }
    const lData = labels.data32S;
    const oData = outMat.data;
    const total = rows * cols;
    for (let p = 0; p < total; p++) {
      if (keep[lData[p]]) {
        oData[p] = 255;
      }
    }
    return outMat;
  } finally {
    labels.delete();
    stats.delete();
    centroids.delete();
  }
}

/**
 * Stage J: Ridge & Side Classification (lines 3088–3231).
 *
 * Caller owns returned `ridgeMaskMat` and `sideMaskMat` and MUST `.delete()` them.
 *
 * @param {any} cv
 * @param {any} bgrMat - CV_8UC3 BGR image
 * @param {any} labMat - CV_8UC3 Lab image (unfiltered)
 * @param {any} fissureMaskMat - CV_8UC1 final smoothed fissure mask
 * @param {{
 *   pxPerCm: number,
 *   minAreaPx: number,
 *   smoothRadius: number,
 *   analyzeSides: boolean,
 * }} opts
 * @returns {{ ridgeMaskMat: any, sideMaskMat: any }}
 */
export function classifyRidgeAndSide(cv, bgrMat, labMat, fissureMaskMat, opts) {
  const { pxPerCm, minAreaPx, smoothRadius, analyzeSides } = opts;
  const height = fissureMaskMat.rows;
  const width = fissureMaskMat.cols;
  const totalPx = width * height;

  const interFissureMat = new cv.Mat();
  cv.bitwise_not(fissureMaskMat, interFissureMat);

  if (!analyzeSides) {
    try {
      const ridgeMaskMat = interFissureMat.clone();
      const sideMaskMat = cv.Mat.zeros(height, width, cv.CV_8UC1);
      return { ridgeMaskMat, sideMaskMat };
    } finally {
      interFissureMat.delete();
    }
  }

  // Extract L-channel from unfiltered Lab Mat
  const labPlanes = new cv.MatVector();
  let lChanMat = null;
  let ridgeRawMat = null;
  let smoothRidgeMat = null;
  let coarseElem = null;
  let ridgeClosedMat = null;
  let ridgeOpenedMat = null;
  let ridgeCoarseMat = null;
  let ridgeMaskMat = null;
  let sideRawMat = null;
  let sideMaskMat = null;

  try {
    cv.split(labMat, labPlanes);
    lChanMat = labPlanes.get(0);
    for (let i = 1; i < labPlanes.size(); i++) {
      const plane = labPlanes.get(i);
      plane.delete();
    }

    // WASM memory can grow during filtering, detaching earlier Mat views.
    const interData = interFissureMat.data.slice();
    correctRidge(lChanMat.data, opts.gain);
    const lChanData = lChanMat.data.slice();
    const ensemble = new Float32Array(totalPx);

    // Score 1: L-channel lightness (bright = ridge)
    _accumulateNorm01(lChanData, interData, ensemble, 1.0, false, opts.v53);

    // Score 2: CLAHE-enhanced L (helps low-contrast bark)
    const clahe = new cv.CLAHE(2.0, new cv.Size(8, 8));
    const lClaheMat = new cv.Mat();
    try {
      clahe.apply(lChanMat, lClaheMat);
      _accumulateNorm01(lClaheMat.data, interData, ensemble, 1.0, false, opts.v53);
    } finally {
      clahe.delete();
      lClaheMat.delete();
    }

    // Score 3: Bilateral-filtered grayscale (noise-reduced lightness)
    const grayMat = new cv.Mat();
    const grayBilMat = new cv.Mat();
    try {
      cv.cvtColor(bgrMat, grayMat, cv.COLOR_BGR2GRAY);
      cv.bilateralFilter(grayMat, grayBilMat, 9, 75, 75);
      correctRidge(grayBilMat.data, opts.gain);
      _accumulateNorm01(grayBilMat.data, interData, ensemble, 1.0, false, opts.v53);
    } finally {
      grayMat.delete();
      grayBilMat.delete();
    }

    // Score 4: EDT from fissure boundary (far from fissure = ridge), 1.5x weight
    const distInterMat = new cv.Mat();
    try {
      cv.distanceTransform(interFissureMat, distInterMat, cv.DIST_L2, 5);
      _accumulateNorm01(distInterMat.data32F, interData, ensemble, 1.5, false, opts.v53);
    } finally {
      distInterMat.delete();
    }

    // Score 5: Downscale 25% then upscale (removes fine texture, keeps broad structure)
    const smallLMat = new cv.Mat();
    const largeLMat = new cv.Mat();
    try {
      const smallW = Math.max(4, Math.trunc(width * 0.25));
      const smallH = Math.max(4, Math.trunc(height * 0.25));
      cv.resize(lChanMat, smallLMat, new cv.Size(smallW, smallH), 0, 0, cv.INTER_AREA);
      cv.resize(smallLMat, largeLMat, new cv.Size(width, height), 0, 0, cv.INTER_LINEAR);
      _accumulateNorm01(largeLMat.data, interData, ensemble, 1.0, false, opts.v53);
    } finally {
      smallLMat.delete();
      largeLMat.delete();
    }

    // Score 6: Local smoothness (low local std = smooth surface = ridge, inverted)
    let win = Math.max(5, Math.trunc(pxPerCm * 0.12));
    if (win % 2 === 0) win += 1;

    const lF32Mat = new cv.Mat(height, width, cv.CV_32FC1);
    const lSqMat = new cv.Mat(height, width, cv.CV_32FC1);
    const meanLMat = new cv.Mat();
    const meanSqMat = new cv.Mat();
    try {
      const lF32Data = lF32Mat.data32F;
      const lSqData = lSqMat.data32F;
      for (let p = 0; p < totalPx; p++) {
        const v = lChanData[p] / 255.0;
        lF32Data[p] = v;
        lSqData[p] = opts.v53 ? lF32Data[p] ** 2 : v * v;
      }
      cv.blur(lF32Mat, meanLMat, new cv.Size(win, win));
      cv.blur(lSqMat, meanSqMat, new cv.Size(win, win));

      const mL = meanLMat.data32F;
      const mSq = meanSqMat.data32F;
      const localStd = new Float32Array(totalPx);
      for (let p = 0; p < totalPx; p++) {
        const lVar = opts.v53 ? Math.fround(mSq[p] - Math.fround(mL[p] ** 2)) : mSq[p] - mL[p] * mL[p];
        localStd[p] = lVar > 0.0 ? Math.sqrt(lVar) : 0.0;
      }
      _accumulateNorm01(localStd, interData, ensemble, 1.0, true, opts.v53);
    } finally {
      lF32Mat.delete();
      lSqMat.delete();
      meanLMat.delete();
      meanSqMat.delete();
    }

    // Finalize ensemble average
    for (let p = 0; p < totalPx; p++) {
      ensemble[p] = ensemble[p] / 7.5;
    }

    // K=2 K-means thresholding on valid inter-fissure ensemble values
    let validCount = 0;
    for (let p = 0; p < totalPx; p++) {
      if (interData[p] > 0) validCount++;
    }

    const ridgeCond = new Uint8Array(totalPx);
    if (validCount >= 2) {
      const samplesMat = new cv.Mat(validCount, 1, cv.CV_32FC1);
      const labelsMat = new cv.Mat();
      const centersMat = new cv.Mat();
      try {
        const sData = samplesMat.data32F;
        let idx = 0;
        for (let p = 0; p < totalPx; p++) {
          if (interData[p] > 0) {
            sData[idx++] = ensemble[p];
          }
        }
        const crit = new cv.TermCriteria(cv.TermCriteria_EPS | cv.TermCriteria_MAX_ITER, 10, 1.0);
        cv.kmeans(samplesMat, 2, labelsMat, crit, 10, cv.KMEANS_PP_CENTERS, centersMat);
        const cData = centersMat.data32F;
        const thresholdVal = (cData[0] + cData[1]) / 2.0;

        for (let p = 0; p < totalPx; p++) {
          if (interData[p] > 0 && ensemble[p] >= thresholdVal) {
            ridgeCond[p] = 1;
          }
        }
      } finally {
        samplesMat.delete();
        labelsMat.delete();
        centersMat.delete();
      }
    } else {
      for (let p = 0; p < totalPx; p++) {
        if (interData[p] > 0) ridgeCond[p] = 1;
      }
    }

    // V26: Side tone constraint (ridge must be brighter in L than side)
    let ridgeLSum = 0.0;
    let ridgeLCount = 0;
    let sideLSum = 0.0;
    let sideLCount = 0;
    for (let p = 0; p < totalPx; p++) {
      if (interData[p] > 0) {
        if (ridgeCond[p]) {
          ridgeLSum += lChanData[p];
          ridgeLCount++;
        } else {
          sideLSum += lChanData[p];
          sideLCount++;
        }
      }
    }
    if (ridgeLCount > 0 && sideLCount > 0) {
      const ridgeLMean = ridgeLSum / ridgeLCount;
      const sideLMean = sideLSum / sideLCount;
      if (ridgeLMean < sideLMean) {
        for (let p = 0; p < totalPx; p++) {
          if (interData[p] > 0) {
            ridgeCond[p] = ridgeCond[p] ? 0 : 1;
          }
        }
      }
    }

    ridgeRawMat = new cv.Mat(height, width, cv.CV_8UC1);
    const ridgeRawData = ridgeRawMat.data;
    for (let p = 0; p < totalPx; p++) {
      ridgeRawData[p] = ridgeCond[p] ? 255 : 0;
    }

    const minRidgeArea = minAreaPx * 2.0;
    smoothRidgeMat = smoothAndDeislandMask(
      cv,
      ridgeRawMat,
      minRidgeArea,
      smoothRadius,
      interFissureMat,
    );

    // V26: Coarse-scale morphological regularisation
    let coarseR = Math.max(3, Math.round(pxPerCm * 0.30));
    if (coarseR % 2 === 0) coarseR += 1;
    coarseElem = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(coarseR, coarseR));

    ridgeClosedMat = new cv.Mat();
    ridgeOpenedMat = new cv.Mat();
    ridgeCoarseMat = new cv.Mat();
    cv.morphologyEx(smoothRidgeMat, ridgeClosedMat, cv.MORPH_CLOSE, coarseElem);
    cv.morphologyEx(ridgeClosedMat, ridgeOpenedMat, cv.MORPH_OPEN, coarseElem);
    cv.bitwise_and(ridgeOpenedMat, interFissureMat, ridgeCoarseMat);

    const minRidgeBlob = Math.max(Math.trunc(minAreaPx * 3), 50);
    ridgeMaskMat = _filterComponentsByMinArea(cv, ridgeCoarseMat, minRidgeBlob);

    sideRawMat = new cv.Mat();
    cv.subtract(interFissureMat, ridgeMaskMat, sideRawMat);

    const minSideBlob = Math.max(Math.trunc(minAreaPx * 2), 30);
    sideMaskMat = _filterComponentsByMinArea(cv, sideRawMat, minSideBlob);

    const ridgeData = ridgeMaskMat.data;
    const sideData = sideMaskMat.data;

    // V29: Enforce full coverage (no pixel in inter_fissure_mask remains unclassified)
    let uncoveredCount = 0;
    for (let p = 0; p < totalPx; p++) {
      if (interData[p] > 0 && ridgeData[p] === 0 && sideData[p] === 0) {
        uncoveredCount++;
      }
    }

    if (uncoveredCount > 0) {
      const invRidgeMat = new cv.Mat();
      const invSideMat = new cv.Mat();
      const distToRidgeMat = new cv.Mat();
      const distToSideMat = new cv.Mat();
      try {
        cv.bitwise_not(ridgeMaskMat, invRidgeMat);
        cv.bitwise_not(sideMaskMat, invSideMat);
        cv.distanceTransform(invRidgeMat, distToRidgeMat, cv.DIST_L2, 5);
        cv.distanceTransform(invSideMat, distToSideMat, cv.DIST_L2, 5);

        const ridgeData = ridgeMaskMat.data, sideData = sideMaskMat.data;
        const dRidge = distToRidgeMat.data32F;
        const dSide = distToSideMat.data32F;
        for (let p = 0; p < totalPx; p++) {
          if (interData[p] > 0 && ridgeData[p] === 0 && sideData[p] === 0) {
            if (dRidge[p] <= dSide[p]) {
              ridgeData[p] = 255;
            } else {
              sideData[p] = 255;
            }
          }
        }
      } finally {
        invRidgeMat.delete();
        invSideMat.delete();
        distToRidgeMat.delete();
        distToSideMat.delete();
      }
    }

    // V29: Enforce side between fissure and ridge
    const elem3 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3));
    const dilatedFissureMat = new cv.Mat();
    try {
      cv.dilate(fissureMaskMat, dilatedFissureMat, elem3, new cv.Point(-1, -1), 1);
      const ridgeData = ridgeMaskMat.data, sideData = sideMaskMat.data;
      const dilData = dilatedFissureMat.data;
      for (let p = 0; p < totalPx; p++) {
        if (dilData[p] > 0 && ridgeData[p] > 0) {
          ridgeData[p] = 0;
          sideData[p] = 255;
        }
      }
    } finally {
      elem3.delete();
      dilatedFissureMat.delete();
    }

    const outRidge = ridgeMaskMat;
    const outSide = sideMaskMat;
    ridgeMaskMat = null;
    sideMaskMat = null;
    return { ridgeMaskMat: outRidge, sideMaskMat: outSide };
  } finally {
    interFissureMat.delete();
    labPlanes.delete();
    if (lChanMat) lChanMat.delete();
    if (ridgeRawMat) ridgeRawMat.delete();
    if (smoothRidgeMat) smoothRidgeMat.delete();
    if (coarseElem) coarseElem.delete();
    if (ridgeClosedMat) ridgeClosedMat.delete();
    if (ridgeOpenedMat) ridgeOpenedMat.delete();
    if (ridgeCoarseMat) ridgeCoarseMat.delete();
    if (ridgeMaskMat) ridgeMaskMat.delete();
    if (sideRawMat) sideRawMat.delete();
    if (sideMaskMat) sideMaskMat.delete();
  }
}

/**
 * Stage K: Ridge Top Tracing & X-Index (lines 3232–3270).
 *
 * @param {any} cv
 * @param {any} ridgeMaskMat - CV_8UC1 ridge mask
 * @param {{ minAreaPx: number, minLenPx: number, lineThickPx: number }} opts
 * @returns {{
 *   ridgeSkeleton: Uint8Array,
 *   ridgeSkelMap: Uint16Array,
 *   ridgeTopPtsList: Array<Array<[number, number]>>,
 *   xIndex: number,
 * }}
 */
export function extractRidgeTopsAndXIndex(cv, ridgeMaskMat, opts) {
  const { minAreaPx, minLenPx, lineThickPx } = opts;
  const height = ridgeMaskMat.rows;
  const width = ridgeMaskMat.cols;
  const totalPx = width * height;

  const ridgeSkeletonMat = cv.Mat.zeros(height, width, cv.CV_8UC1);
  const tempSkelMat = cv.Mat.zeros(height, width, cv.CV_8UC1);
  const ridgeSkelMap = new Uint16Array(totalPx);
  /** @type {Array<Array<[number, number]>>} */
  const ridgeTopPtsList = [];
  const zeroScalar = new cv.Scalar(0);

  let rLabels = null;
  let rStats = null;
  let rCentroids = null;
  let overlapBinMat = null;
  let cLabels = null;
  let cStats = null;
  let cCentroids = null;

  try {
    if (cv.countNonZero(ridgeMaskMat) > 0) {
      rLabels = new cv.Mat();
      rStats = new cv.Mat();
      rCentroids = new cv.Mat();
      const numR = cv.connectedComponentsWithStats(ridgeMaskMat, rLabels, rStats, rCentroids, 8, cv.CV_32S);
      const rStatsData = rStats.data32S.slice();

      for (let ri = 1; ri < numR; ri++) {
        const rLabelsData = rLabels.data32S;
        const ra = rStatsData[ri * 5 + cv.CC_STAT_AREA];
        if (ra < minAreaPx) continue;

        const rx = rStatsData[ri * 5 + cv.CC_STAT_LEFT];
        const ry = rStatsData[ri * 5 + cv.CC_STAT_TOP];
        const rw = rStatsData[ri * 5 + cv.CC_STAT_WIDTH];
        const rh = rStatsData[ri * 5 + cv.CC_STAT_HEIGHT];

        const compCrop = new Uint8Array(rw * rh);
        for (let r = 0; r < rh; r++) {
          const srcOff = (ry + r) * width + rx;
          const dstOff = r * rw;
          for (let c = 0; c < rw; c++) {
            if (rLabelsData[srcOff + c] === ri) {
              compCrop[dstOff + c] = 255;
            }
          }
        }

        const { segments } = tracePatchLine(cv, compCrop, rw, rh, minLenPx);
        for (const seg of segments) {
          /** @type {Array<[number, number]>} */
          const segGlobal = seg.map((pt) => [pt[0] + rx, pt[1] + ry]);
          _drawGlobalPolyline(cv, ridgeSkeletonMat, segGlobal, 255, lineThickPx);
          tempSkelMat.setTo(zeroScalar);
          _drawGlobalPolyline(cv, tempSkelMat, segGlobal, 1, 1);
          const tData = tempSkelMat.data;
          for (let p = 0; p < totalPx; p++) {
            ridgeSkelMap[p] += tData[p];
          }
          ridgeTopPtsList.push(segGlobal);
        }
      }
    }

    // X-index: crossings of RIDGE midlines (clusters of >= 5 overlap pixels)
    overlapBinMat = cv.Mat.zeros(height, width, cv.CV_8UC1);
    const overlapData = overlapBinMat.data;
    for (let p = 0; p < totalPx; p++) {
      if (ridgeSkelMap[p] > 1) {
        overlapData[p] = 255;
      }
    }

    cLabels = new cv.Mat();
    cStats = new cv.Mat();
    cCentroids = new cv.Mat();
    const numCrossR = cv.connectedComponentsWithStats(overlapBinMat, cLabels, cStats, cCentroids, 8, cv.CV_32S);
    const cStatsData = cStats.data32S;
    let xIndex = 0;
    for (let ci = 1; ci < numCrossR; ci++) {
      if (cStatsData[ci * 5 + cv.CC_STAT_AREA] >= 5) {
        xIndex++;
      }
    }

    return {
      ridgeSkeleton: matToUint8Array(ridgeSkeletonMat),
      ridgeSkelMap,
      ridgeTopPtsList,
      xIndex,
    };
  } finally {
    ridgeSkeletonMat.delete();
    tempSkelMat.delete();
    if (rLabels) rLabels.delete();
    if (rStats) rStats.delete();
    if (rCentroids) rCentroids.delete();
    if (overlapBinMat) overlapBinMat.delete();
    if (cLabels) cLabels.delete();
    if (cStats) cStats.delete();
    if (cCentroids) cCentroids.delete();
  }
}
