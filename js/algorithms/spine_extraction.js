/**
 * js/algorithms/spine_extraction.js — W3 v50 Patch Spine Extraction (without W4 exits / W5 branches)
 *
 * Exact port of `_extract_patch_spine` (lines 3105–3382) and `_is_line_in_mask` (lines 3091–3103)
 * from `microquadrat_analyzer_-_ridge_detection_v50.py`.
 *
 * @module algorithms/spine_extraction
 */

import {
  SPINE_CENTER_POWER,
  SPINE_FRAME_TOL_PX,
} from '../config/spine_settings.js';
import {
  spineDijkstra,
  spineDt,
  spineFarthest,
  spineSweep,
  spineTrace,
} from './spine_core.js';
import {
  spineFrameRuns,
  spineSnapToFrame,
} from './frame_runs.js';

/**
 * Returns true if the straight line segment between `p1` and `p2` ([x, y])
 * lies entirely within `mask` (> 0).
 * Matches Python `_is_line_in_mask(p1, p2, mask)`.
 *
 * @param {[number, number]} p1
 * @param {[number, number]} p2
 * @param {Uint8Array} mask - Row-major w*h mask
 * @param {number} w
 * @param {number} h
 * @returns {boolean}
 */
export function isLineInMask(p1, p2, mask, w, h) {
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const dist = Math.hypot(dx, dy);
  const nSamples = Math.max(2, Math.ceil(dist) + 1);
  const denom = nSamples - 1;

  for (let s = 0; s < nSamples; s++) {
    const t = denom > 0 ? s / denom : 0;
    const ix = Math.round(p1[0] + dx * t);
    const iy = Math.round(p1[1] + dy * t);
    if (ix < 0 || ix >= w || iy < 0 || iy >= h) return false;
    if (mask[iy * w + ix] === 0) return false;
  }
  return true;
}

/**
 * Compute 2D PCA orientation angle and aspect ratio matching `cv2.PCACompute2`.
 *
 * @param {Int32Array} xs
 * @param {Int32Array} ys
 * @param {number} count
 * @returns {{ angleDeg: number, aspectRatio: number }}
 */
function _computePcaAngleAndAspect(xs, ys, count) {
  let sumX = 0.0;
  let sumY = 0.0;
  for (let i = 0; i < count; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const meanX = sumX / count;
  const meanY = sumY / count;

  let cxx = 0.0;
  let cxy = 0.0;
  let cyy = 0.0;
  for (let i = 0; i < count; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    cxx += dx * dx;
    cxy += dx * dy;
    cyy += dy * dy;
  }
  cxx /= count;
  cxy /= count;
  cyy /= count;

  const trace = cxx + cyy;
  const diff = cxx - cyy;
  const disc = Math.sqrt(Math.max(0.0, diff * diff + 4.0 * cxy * cxy));
  const eig1 = 0.5 * (trace + disc);
  const eig2 = 0.5 * (trace - disc);

  let v1x, v1y;
  if (Math.abs(cxy) > 1e-12) {
    v1x = eig1 - cyy;
    v1y = cxy;
  } else if (cxx >= cyy) {
    v1x = 1.0;
    v1y = 0.0;
  } else {
    v1x = 0.0;
    v1y = 1.0;
  }
  const norm = Math.hypot(v1x, v1y) || 1.0;
  v1x /= norm;
  v1y /= norm;

  const angleDeg = ((Math.atan2(v1y, v1x) * 180.0) / Math.PI + 180.0) % 180.0;
  const val1 = Math.max(1e-5, eig1);
  const val2 = Math.max(1e-5, eig2);
  const aspectRatio = Math.sqrt(val1 / val2);

  return { angleDeg, aspectRatio };
}

/**
 * Total Euclidean polyline length.
 *
 * @param {Array<[number, number]>} pts
 * @returns {number}
 */
function _polylineLength(pts) {
  let len = 0.0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  }
  return len;
}

/**
 * Simplify a polyline with OpenCV.js `approxPolyDP`.
 *
 * @param {any} cv
 * @param {Array<[number, number]>} pts
 * @param {number} epsilon
 * @returns {Array<[number, number]>}
 */
function _approxPolyDP(cv, pts, epsilon) {
  const flat = new Float32Array(pts.length * 2);
  for (let i = 0; i < pts.length; i++) {
    flat[i * 2] = pts[i][0];
    flat[i * 2 + 1] = pts[i][1];
  }
  const curve = cv.matFromArray(pts.length, 1, cv.CV_32FC2, flat);
  const approx = new cv.Mat();
  try {
    cv.approxPolyDP(curve, approx, epsilon, false);
    const n = approx.rows;
    if (n < 2) return pts;
    const data = approx.data32F;
    /** @type {Array<[number, number]>} */
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      out[i] = [data[i * 2], data[i * 2 + 1]];
    }
    return out;
  } finally {
    curve.delete();
    approx.delete();
  }
}

/**
 * Extract centred spine for one binary patch crop (W3: main path only,
 * without W4 frame exits or W5 side branches).
 *
 * @param {any} cv - Initialized OpenCV.js instance
 * @param {Uint8Array} compCrop - Row-major w*h binary mask (>0 is patch)
 * @param {number} w
 * @param {number} h
 * @param {number} minLenPx
 * @param {[number, number, number, number]|null} [frameInfo=null] - [x0, y0, imageWidth, imageHeight]
 * @returns {{ segments: Array<Array<[number, number]>>, angleDeg: number, aspectRatio: number }}
 */
export function extractPatchSpine(cv, compCrop, w, h, minLenPx, frameInfo = null) {
  const total = w * h;
  const mask = new Uint8Array(total);
  let fgCount = 0;
  for (let p = 0; p < total; p++) {
    if (compCrop[p] > 0) {
      mask[p] = 1;
      fgCount++;
    }
  }

  if (fgCount < Math.max(12, minLenPx)) {
    return { segments: [], angleDeg: 0.0, aspectRatio: 1.0 };
  }

  // Row-major pixel coordinates (matches np.where(mask > 0))
  const xs = new Int32Array(fgCount);
  const ys = new Int32Array(fgCount);
  let k = 0;
  for (let y = 0; y < h; y++) {
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      if (mask[rowOff + x] > 0) {
        xs[k] = x;
        ys[k] = y;
        k++;
      }
    }
  }

  const { angleDeg, aspectRatio } = _computePcaAngleAndAspect(xs, ys, fgCount);

  const tol = Math.trunc(SPINE_FRAME_TOL_PX);
  /** @type {[boolean, boolean, boolean, boolean]} */
  const flags = frameInfo !== null
    ? [
        frameInfo[0] <= tol,
        frameInfo[1] <= tol,
        frameInfo[0] + w >= frameInfo[2] - tol,
        frameInfo[1] + h >= frameInfo[3] - tol,
      ]
    : [false, false, false, false];

  const runsAll = spineFrameRuns(mask, w, h, flags, tol);
  const sides = ['L', 'T', 'R', 'B'];
  /** @type {[boolean, boolean, boolean, boolean]} */
  const openFlags = [
    Boolean(flags[0]) && !runsAll.some((r) => r.hug && r.side === sides[0]),
    Boolean(flags[1]) && !runsAll.some((r) => r.hug && r.side === sides[1]),
    Boolean(flags[2]) && !runsAll.some((r) => r.hug && r.side === sides[2]),
    Boolean(flags[3]) && !runsAll.some((r) => r.hug && r.side === sides[3]),
  ];
  const runs = runsAll.filter((r) => !r.hug);

  const dt = spineDt(cv, mask, w, h, openFlags);

  const centreCost = new Float64Array(total);
  let maxRaw = 0.0;
  for (let p = 0; p < total; p++) {
    const rc = 1.0 / Math.pow(dt[p] + 0.5, SPINE_CENTER_POWER);
    centreCost[p] = rc;
    if (rc > maxRaw) maxRaw = rc;
  }
  for (let p = 0; p < total; p++) {
    centreCost[p] = 0.02 + centreCost[p] / maxRaw;
  }

  // 1) Two tips of the patch
  const midIdx = fgCount >> 1;
  /** @type {[number, number]} */
  const seed = [xs[midIdx], ys[midIdx]];
  const d0 = spineSweep(mask, w, h, [seed]);
  const tipA = spineFarthest(d0, w).point;
  const dA = spineSweep(mask, w, h, [tipA]);
  const { point: tipB, dist: geoLen } = spineFarthest(dA, w);

  if (geoLen < minLenPx) {
    return { segments: [], angleDeg, aspectRatio };
  }

  // 2) Frame snapping of the two tips
  let endA = tipA;
  let endB = tipB;
  const runA = spineSnapToFrame(tipA, runs, w, h, tol);
  const runB = spineSnapToFrame(tipB, runs, w, h, tol);
  if (!(runA !== null && runB !== null && runA === runB)) {
    if (runA !== null) endA = runA.center;
    if (runB !== null) endB = runB.center;
    const rawSep = Math.hypot(tipA[0] - tipB[0], tipA[1] - tipB[1]);
    const newSep = Math.hypot(endA[0] - endB[0], endA[1] - endB[1]);
    if (newSep < Math.max(minLenPx, 0.5 * rawSep)) {
      endA = tipA;
      endB = tipB;
    }
  }

  // 3) Centred path between the two ends
  const { parent } = spineDijkstra(mask, w, h, centreCost, [endA], endB, true);
  const mainPath = spineTrace(parent, w, endB);
  const rawPaths = [mainPath];

  // TODO W4: frame exits (block 3b)

  // TODO W5: side branches (block 4)

  // 5) Smooth (never leaving the patch) and simplify
  /** @type {Array<Array<[number, number]>>} */
  const segments = [];
  const minOutLen = Math.max(3.0, minLenPx / 5.0);

  for (const path of rawPaths) {
    if (path.length < 2) continue;

    /** @type {Array<[number, number]>} */
    let p = path.map((pt) => [pt[0], pt[1]]);
    if (p.length >= 5) {
      for (let pass = 0; pass < 3; pass++) {
        /** @type {Array<[number, number]>} */
        const q = p.map((pt) => [pt[0], pt[1]]);
        for (let idx = 1; idx < p.length - 1; idx++) {
          const lo = Math.max(0, idx - 3);
          const hi = Math.min(p.length, idx + 4);
          let sx = 0.0;
          let sy = 0.0;
          const cnt = hi - lo;
          for (let j = lo; j < hi; j++) {
            sx += p[j][0];
            sy += p[j][1];
          }
          /** @type {[number, number]} */
          const cand = [sx / cnt, sy / cnt];
          if (
            isLineInMask(q[idx - 1], cand, compCrop, w, h) &&
            isLineInMask(cand, p[idx + 1], compCrop, w, h)
          ) {
            q[idx] = cand;
          }
        }
        p = q;
      }
      p[0] = [path[0][0], path[0][1]];
      p[p.length - 1] = [path[path.length - 1][0], path[path.length - 1][1]];
    }

    const segLenDp = _polylineLength(p);
    const epsilon = Math.min(3.0, Math.max(1.0, segLenDp * 0.015));
    const seg = _approxPolyDP(cv, p, epsilon);

    if (_polylineLength(seg) > minOutLen) {
      segments.push(seg);
    }
  }

  return { segments, angleDeg, aspectRatio };
}
