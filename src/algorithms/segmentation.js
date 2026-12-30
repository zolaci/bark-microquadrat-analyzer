import {refineMixed} from '../../js/v53/combined.js';
import {linkColour,lateralGain} from '../../js/v53/colour.js';
/**
 * algorithms/segmentation.js — Tone-specific fissure segmentation & mask fusion
 *
 * Authoritative Python v37 reference:
 *   `_execute_fissure_detection` lines 2784–2935 (`microquadrat_analyzer - ridge detection_v37.py`)
 *
 * Implements:
 *   Stage A: Reddish-brown segmentation (BGR channel ratios + LAB a* > 132 + vertical closing + geometric filter)
 *   Stage B: Dark segmentation (LAB bilateral filter + K=4 K-means + morphological close/open)
 *   Stage C: Light segmentation (LAB L/A/B thresholds + BGR warm ratio guard + vertical closing + geometric filter)
 *   Stage D: Tone-based mask fusion
 *
 * All functions are pure and explicitly release intermediate OpenCV Mats.
 *
 * @module algorithms/segmentation
 */

import { matToUint8Array } from './cvUtils.js';

export const FISSURE_TONES = Object.freeze({
  DARK: 'Dark',
  REDDISH_BROWN: 'Reddish-brown',
  MIXED: 'Mixed (Dark & Reddish-brown)',
  LIGHT: 'Light',
});

/**
 * Filter connected components by vertical height, aspect ratio (H/W >= 2.0),
 * and minimum pixel area. Matches Python lines 2823–2833 and 2901–2910.
 *
 * @param {any} cv
 * @param {any} binaryMat - CV_8UC1 input mask
 * @param {number} pxPerCm
 * @returns {any} New CV_8UC1 Mat with surviving components set to 255
 */
function _filterVerticallyElongatedComponents(cv, binaryMat, pxPerCm) {
  const rows = binaryMat.rows;
  const cols = binaryMat.cols;
  const minHPx = Math.max(5, Math.round(pxPerCm * 0.30));
  const minAreaPx = Math.max(10, Math.floor(minHPx / 2));

  const labels = new cv.Mat();
  const stats = new cv.Mat();
  const centroids = new cv.Mat();
  const outMat = cv.Mat.zeros(rows, cols, cv.CV_8UC1);

  try {
    const n = cv.connectedComponentsWithStats(binaryMat, labels, stats, centroids, 8, cv.CV_32S);
    const keep = new Uint8Array(n);
    const sData = stats.data32S;

    for (let i = 1; i < n; i++) {
      const rw = Math.max(1, sData[i * 5 + cv.CC_STAT_WIDTH]);
      const rh = sData[i * 5 + cv.CC_STAT_HEIGHT];
      const ra = sData[i * 5 + cv.CC_STAT_AREA];
      if (rh >= minHPx && (rh / rw) >= 2.0 && ra >= minAreaPx) {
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
    return outMat.clone();
  } finally {
    labels.delete();
    stats.delete();
    centroids.delete();
    outMat.delete();
  }
}

/**
 * Stage A: Reddish-brown / directional-texture fissure segmentation (lines 2787–2838).
 *
 * @param {any} cv
 * @param {any} bgrMat - CV_8UC3 BGR image
 * @param {any} labMat - CV_8UC3 Lab image
 * @param {number} pxPerCm
 * @returns {any} CV_8UC1 mask Mat (caller must delete)
 */
export function segmentReddishBrown(cv, bgrMat, labMat, pxPerCm, round) {
  const rows = bgrMat.rows;
  const cols = bgrMat.cols;
  const total = rows * cols;

  const seedMat = cv.Mat.zeros(rows, cols, cv.CV_8UC1);
  const chainedMat = new cv.Mat();
  let vertElem = null;

  try {
    const bgr = bgrMat.data;
    const lab = labMat.data;
    const seed = seedMat.data;

    for (let p = 0; p < total; p++) {
      const idx = p * 3;
      const b = bgr[idx];
      const g = bgr[idx + 1];
      const r = bgr[idx + 2];
      const aStar = lab[idx + 1];

      // R > G * 1.10 && G > B && R > 50 && a* > 132
      if (r > g * 1.10 && g > b && r > 50 && aStar > 132) {
        seed[p] = 255;
      }
    }

    if (round) return linkColour(cv, seedMat, pxPerCm, round);
    let vertK = Math.max(9, Math.round(pxPerCm * 0.15));
    if (vertK % 2 === 0) vertK += 1;
    vertElem = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, vertK));
    cv.morphologyEx(seedMat, chainedMat, cv.MORPH_CLOSE, vertElem);

    return _filterVerticallyElongatedComponents(cv, chainedMat, pxPerCm);
  } finally {
    seedMat.delete();
    chainedMat.delete();
    if (vertElem) vertElem.delete();
  }
}

/**
 * Stage B: Dark fissure segmentation via bilateral filtering + K=4 K-means on LAB
 * + morphological close & open (lines 2840–2868).
 *
 * @param {any} cv
 * @param {any} labMat - CV_8UC3 Lab image
 * @param {number} pxPerCm
 * @param {number} [kernelCm=0.05]
 * @returns {any} CV_8UC1 mask Mat (caller must delete)
 */
export function segmentDarkKMeans(cv, labMat, pxPerCm, kernelCm = 0.05, gain, round = Math.round) {
  const rows = labMat.rows;
  const cols = labMat.cols;
  const total = rows * cols;

  if (total < 4) {
    return cv.Mat.zeros(rows, cols, cv.CV_8UC1);
  }

  const labFiltered = new cv.Mat();
  const samples = new cv.Mat(total, 3, cv.CV_32F);
  const labels = new cv.Mat();
  const centers = new cv.Mat();
  const rawMask = cv.Mat.zeros(rows, cols, cv.CV_8UC1);
  const closedMask = new cv.Mat();
  const openedMask = new cv.Mat();
  let structElem = null;

  try {
    cv.bilateralFilter(labMat, labFiltered, 9, 75, 75);

    const labData = labFiltered.data;
    const zData = samples.data32F;
    const len = total * 3;
    for (let i = 0; i < len; i++) {
      zData[i] = labData[i];
    }

    const K = 4;
    const criteria = new cv.TermCriteria(cv.TermCriteria_EPS + cv.TermCriteria_MAX_ITER, 10, 1.0);
    cv.kmeans(samples, K, labels, criteria, 10, cv.KMEANS_PP_CENTERS, centers);

    // Select the darkest cluster (lowest L channel = centers[k, 0])
    const cData = centers.data32F;
    let darkestCluster = 0;
    let lowestL = cData[0];
    for (let k = 1; k < K; k++) {
      const lVal = cData[k * 3];
      if (lVal < lowestL) {
        lowestL = lVal;
        darkestCluster = k;
      }
    }

    const levels = [0,3,6,9].map(i=>cData[i]).sort((a,b)=>a-b);
    const cutoff = gain && Math.max(Math.fround((levels[0]+levels[1])/2), .55*gain.reference);
    const filteredData = labFiltered.data;
    const lData = labels.data32S;
    const rawData = rawMask.data;
    for (let p = 0; p < total; p++) {
      if (lData[p] === darkestCluster) {
        if (gain && gain.map[p] > 1 && Math.fround(filteredData[p * 3] * gain.map[p]) > cutoff) continue;
        rawData[p] = 255;
      }
    }

    let kernelPx = Math.max(3, round(kernelCm * pxPerCm));
    if (kernelPx % 2 === 0) kernelPx += 1;

    structElem = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(kernelPx, kernelPx));
    cv.morphologyEx(rawMask, closedMask, cv.MORPH_CLOSE, structElem);
    cv.morphologyEx(closedMask, openedMask, cv.MORPH_OPEN, structElem);

    return openedMask.clone();
  } finally {
    labFiltered.delete();
    samples.delete();
    labels.delete();
    centers.delete();
    rawMask.delete();
    closedMask.delete();
    openedMask.delete();
    if (structElem) structElem.delete();
  }
}

/**
 * Stage C: Light fissure segmentation (beige/cream/greyish-pink/sand tones) (lines 2869–2910).
 *
 * @param {any} cv
 * @param {any} bgrMat - CV_8UC3 BGR image
 * @param {any} labMat - CV_8UC3 Lab image
 * @param {number} pxPerCm
 * @returns {any} CV_8UC1 mask Mat (caller must delete)
 */
export function segmentLight(cv, bgrMat, labMat, pxPerCm, round) {
  const rows = bgrMat.rows;
  const cols = bgrMat.cols;
  const total = rows * cols;

  const seedMat = cv.Mat.zeros(rows, cols, cv.CV_8UC1);
  const chainedMat = new cv.Mat();
  let vertElem = null;

  try {
    const bgr = bgrMat.data;
    const lab = labMat.data;
    const seed = seedMat.data;

    for (let p = 0; p < total; p++) {
      const idx = p * 3;
      const b = bgr[idx];
      const g = bgr[idx + 1];
      const r = bgr[idx + 2];

      const lStar = lab[idx];
      const aStar = lab[idx + 1];
      const bStar = lab[idx + 2];

      // LAB conditions + RGB warm ratio guard
      if (lStar > 110 && bStar > 130 && aStar >= 128 && aStar <= 148 && r >= g && g > b) {
        seed[p] = 255;
      }
    }

    // Note: Python line 2895 uses int(self.current_pxcm * 0.15) (truncation)
    if (round) return linkColour(cv, seedMat, pxPerCm, round);
    let vertKLight = Math.max(9, Math.trunc(pxPerCm * 0.15));
    if (vertKLight % 2 === 0) vertKLight += 1;
    vertElem = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, vertKLight));
    cv.morphologyEx(seedMat, chainedMat, cv.MORPH_CLOSE, vertElem);

    return _filterVerticallyElongatedComponents(cv, chainedMat, pxPerCm);
  } finally {
    seedMat.delete();
    chainedMat.delete();
    if (vertElem) vertElem.delete();
  }
}

/**
 * Stage D: Fuse tone-specific masks according to selected tone (lines 2912–2933).
 *
 * @param {any} cv
 * @param {{ darkMat: any, rbMat: any, lightMat: any }} masks
 * @param {string} tone
 * @param {number} rows
 * @param {number} cols
 * @returns {any} CV_8UC1 fused mask Mat (caller must delete)
 */
export function fuseToneMasks(cv, { darkMat, rbMat, lightMat }, tone, rows, cols) {
  if (tone === FISSURE_TONES.DARK) {
    return darkMat.clone();
  }
  if (tone === FISSURE_TONES.REDDISH_BROWN) {
    return rbMat && cv.countNonZero(rbMat) > 0
      ? rbMat.clone()
      : cv.Mat.zeros(rows, cols, cv.CV_8UC1);
  }
  if (tone === FISSURE_TONES.LIGHT) {
    return lightMat && cv.countNonZero(lightMat) > 0
      ? lightMat.clone()
      : cv.Mat.zeros(rows, cols, cv.CV_8UC1);
  }
  // Mixed (Dark & Reddish-brown) or default
  if (rbMat) {
    const fused = new cv.Mat();
    cv.bitwise_or(darkMat, rbMat, fused);
    return fused;
  }
  return darkMat.clone();
}

/**
 * Run all tone-specific segmentations and mask fusion, returning both the fused Mat
 * (for downstream pipeline stages) and detached Uint8Array intermediate masks
 * for debugging and validation.
 *
 * @param {any} cv
 * @param {any} bgrMat - CV_8UC3 BGR image
 * @param {{ pxPerCm: number, fissureTone: string, kernelCm?: number, includeIntermediateMasks?: boolean, refineMixed?: boolean }} params
 * @returns {{
 *   fusedMat: any,
 *   labMat: any,
 *   intermediateMasks: {
 *     dark: Uint8Array|null,
 *     reddishBrown: Uint8Array|null,
 *     light: Uint8Array|null,
 *     fused: Uint8Array|null,
 *   }
 * }}
 */
export function runToneSegmentation(cv, bgrMat, params) {
  const {
    pxPerCm,
    fissureTone,
    kernelCm = 0.05,
    includeIntermediateMasks = true,
  } = params;

  const rows = bgrMat.rows;
  const cols = bgrMat.cols;
  const labMat = new cv.Mat();
  cv.cvtColor(bgrMat, labMat, cv.COLOR_BGR2Lab);

  let rbMat = null;
  let darkMat = null;
  let lightMat = null;
  let fusedMat = null;

  try {
    // Compute all three tone-specific masks when inspectable intermediate masks
    // are requested, or only those required by the selected tone.
    const needRb = includeIntermediateMasks
      || fissureTone === FISSURE_TONES.REDDISH_BROWN
      || fissureTone === FISSURE_TONES.MIXED
      || !fissureTone;
    const needDark = includeIntermediateMasks
      || fissureTone === FISSURE_TONES.DARK
      || fissureTone === FISSURE_TONES.MIXED
      || !fissureTone;
    const needLight = includeIntermediateMasks
      || fissureTone === FISSURE_TONES.LIGHT;

    const gain = needDark && params.round ? lateralGain(cv, labMat, pxPerCm) : null;
    if (needRb) rbMat = segmentReddishBrown(cv, bgrMat, labMat, pxPerCm, params.round);
    if (needDark) darkMat = segmentDarkKMeans(cv, labMat, pxPerCm, kernelCm, gain, params.round);
    if (needLight) lightMat = segmentLight(cv, bgrMat, labMat, pxPerCm, params.round);

    fusedMat = fuseToneMasks(
      cv,
      { darkMat, rbMat, lightMat },
      fissureTone,
      rows,
      cols,
    );

    if (params.refineMixed && fissureTone === FISSURE_TONES.MIXED)
      refineMixed(cv, bgrMat, fusedMat, rbMat, pxPerCm);

    const intermediateMasks = !includeIntermediateMasks && params.retainToneMasks === false ? null : {
      dark: darkMat ? matToUint8Array(darkMat) : null,
      reddishBrown: rbMat ? matToUint8Array(rbMat) : null,
      light: lightMat ? matToUint8Array(lightMat) : null,
      fused: includeIntermediateMasks ? matToUint8Array(fusedMat) : null,
    };

    return { fusedMat, labMat, intermediateMasks, gain: gain?.map };
  } catch (err) {
    fusedMat?.delete();
    labMat.delete();
    throw err;
  } finally {
    if (rbMat) rbMat.delete();
    if (darkMat) darkMat.delete();
    if (lightMat) lightMat.delete();
  }
}
