/**
 * algorithms/rectification.js — Perspective rectification, graduation detection, and reference scale calibration
 *
 * Authoritative Python v37 reference (`microquadrat_analyzer - ridge detection_v37.py`):
 *   - `detect_ticks_along_polyline` (lines 1655–1686)
 *   - `sort_points_along_polyline` (lines 1696–1712)
 *   - `get_nearest_point_index` (lines 1723–1728)
 *   - `execute_calibration` (lines 1730–1757)
 *   - `rectify` (lines 1784–1846)
 *
 * All functions are pure (no DOM, no AppState) and release OpenCV Mats in try/finally.
 *
 * @module algorithms/rectification
 */

import { checkDimensions, checkScale } from './limits.js';
import { rgbaToBgrMat } from './cvUtils.js';

/**
 * Sample points at ~1 px spacing along a polyline, matching Python
 * `detect_ticks_along_polyline` (lines 1656–1665).
 *
 * @param {Array<[number, number]>} polyline
 * @returns {{ xs: Float32Array, ys: Float32Array, count: number }}
 */
export function samplePolylinePoints(polyline) {
  if (!polyline || polyline.length < 2) {
    return { xs: new Float32Array(0), ys: new Float32Array(0), count: 0 };
  }

  const ptsX = [];
  const ptsY = [];
  const nSeg = polyline.length - 1;

  for (let i = 0; i < nSeg; i++) {
    const p1 = polyline[i];
    const p2 = polyline[i + 1];
    const dx = p2[0] - p1[0];
    const dy = p2[1] - p1[1];
    const dist = Math.hypot(dx, dy);
    const numSamples = Math.max(2, Math.ceil(dist));
    const isLast = i === nSeg - 1;
    const denom = isLast ? (numSamples - 1) : numSamples;

    for (let k = 0; k < numSamples; k++) {
      const t = denom > 0 ? k / denom : 0;
      ptsX.push(Math.fround(p1[0] + t * dx));
      ptsY.push(Math.fround(p1[1] + t * dy));
    }
  }

  return {
    xs: Float32Array.from(ptsX),
    ys: Float32Array.from(ptsY),
    count: ptsX.length,
  };
}

/**
 * 1D convolution with a 3-tap kernel in NumPy `mode='same'` (zero-padded boundaries).
 * Default kernel matches Python `[0.25, 0.5, 0.25]`.
 *
 * @param {Float32Array|Array<number>} arr
 * @param {[number, number, number]} [kernel=[0.25, 0.5, 0.25]]
 * @returns {Float32Array}
 */
export function convolveSame3(arr, kernel = [0.25, 0.5, 0.25]) {
  const n = arr.length;
  const out = new Float32Array(n);
  if (n === 0) return out;

  const k0 = kernel[0];
  const k1 = kernel[1];
  const k2 = kernel[2];

  for (let i = 0; i < n; i++) {
    const prev = i > 0 ? arr[i - 1] : 0.0;
    const curr = arr[i];
    const next = i + 1 < n ? arr[i + 1] : 0.0;
    // Matches np.convolve(arr, [k0, k1, k2], mode='same'):
    // full[i+1] = k0 * arr[i+1] + k1 * arr[i] + k2 * arr[i-1]
    out[i] = k0 * next + k1 * curr + k2 * prev;
  }

  return out;
}

/**
 * Detect local maxima in a smoothed inverted grayscale profile, matching Python
 * `detect_ticks_along_polyline` (lines 1673–1686).
 *
 * @param {Float32Array|Array<number>} smoothed
 * @param {number} [sensitivity=70] - Integer 1..100 (default 70)
 * @returns {number[]} Indices of detected peak samples
 */
export function findGraduationPeaks(smoothed, sensitivity = 70) {
  const n = smoothed.length;
  if (n < 3) return [];

  let pMin = smoothed[0];
  let pMax = smoothed[0];
  for (let i = 1; i < n; i++) {
    const v = smoothed[i];
    if (v < pMin) pMin = v;
    if (v > pMax) pMax = v;
  }

  const pRange = Math.max(1.0, pMax - pMin);
  const sensVal = Number(sensitivity);
  const threshold = pMin + (pRange * ((100.0 - sensVal) / 100.0) * 0.85);
  const minDistPx = Math.max(2, Math.trunc(n / 450));

  /** @type {number[]} */
  const peaks = [];
  for (let i = 1; i < n - 1; i++) {
    const cur = smoothed[i];
    if (cur > smoothed[i - 1] && cur >= smoothed[i + 1] && cur > threshold) {
      if (peaks.length === 0 || (i - peaks[peaks.length - 1]) >= minDistPx) {
        peaks.push(i);
      } else if (cur > smoothed[peaks[peaks.length - 1]]) {
        peaks[peaks.length - 1] = i;
      }
    }
  }

  return peaks;
}

/**
 * Detect graduation mark positions along a user-drawn polyline using OpenCV.js
 * grayscale conversion + bilinear `cv.remap`.
 *
 * @param {any} cv - Initialized OpenCV.js instance
 * @param {Uint8ClampedArray|Uint8Array} rgbaData
 * @param {number} width
 * @param {number} height
 * @param {Array<[number, number]>} polyline
 * @param {number} [sensitivity=70]
 * @returns {Array<[number, number]>} Detected graduation marks `[x, y]`
 */
export function detectGraduationsAlongPolyline(cv, rgbaData, width, height, polyline, sensitivity = 70) {
  const { xs, ys, count } = samplePolylinePoints(polyline);
  if (count < 3) return [];

  let bgrMat = null;
  let grayMat = null;
  let mapXMat = null;
  let mapYMat = null;
  let profileMat = null;
  let borderVal = null;

  try {
    bgrMat = rgbaToBgrMat(cv, rgbaData, width, height);
    grayMat = new cv.Mat();
    cv.cvtColor(bgrMat, grayMat, cv.COLOR_BGR2GRAY);

    mapXMat = new cv.Mat(count, 1, cv.CV_32FC1);
    mapYMat = new cv.Mat(count, 1, cv.CV_32FC1);
    mapXMat.data32F.set(xs);
    mapYMat.data32F.set(ys);

    profileMat = new cv.Mat();
    borderVal = new cv.Scalar();
    cv.remap(grayMat, profileMat, mapXMat, mapYMat, cv.INTER_LINEAR, cv.BORDER_CONSTANT, borderVal);

    const profileData = profileMat.data;
    const invProfile = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      invProfile[i] = 255.0 - profileData[i];
    }

    const smoothed = convolveSame3(invProfile, [0.25, 0.5, 0.25]);
    const peakIndices = findGraduationPeaks(smoothed, sensitivity);

    return peakIndices.map((idx) => [xs[idx], ys[idx]]);
  } finally {
    if (profileMat) profileMat.delete();
    if (mapYMat) mapYMat.delete();
    if (mapXMat) mapXMat.delete();
    if (grayMat) grayMat.delete();
    if (bgrMat) bgrMat.delete();
  }
}

/**
 * Sort graduation marks by their arc-length projection along `polyline`.
 * Exact port of Python `sort_points_along_polyline` (lines 1696–1712).
 *
 * @param {Array<[number, number]>} points
 * @param {Array<[number, number]>} polyline
 * @returns {Array<[number, number]>}
 */
export function sortPointsAlongPolyline(points, polyline) {
  if (!points || points.length === 0 || !polyline || polyline.length < 2) {
    return (points || []).map((p) => [p[0], p[1]]);
  }

  const projectParam = (pt) => {
    let bestT = 0;
    let minD = Infinity;
    let cumLen = 0;

    for (let i = 0; i < polyline.length - 1; i++) {
      const p1 = polyline[i];
      const p2 = polyline[i + 1];
      const sx = p2[0] - p1[0];
      const sy = p2[1] - p1[1];
      const L = Math.hypot(sx, sy);
      if (L === 0) continue;

      const u = Math.max(0, Math.min(1, ((pt[0] - p1[0]) * sx + (pt[1] - p1[1]) * sy) / (L * L)));
      const projX = p1[0] + u * sx;
      const projY = p1[1] + u * sy;
      const d = Math.hypot(pt[0] - projX, pt[1] - projY);
      if (d < minD) {
        minD = d;
        bestT = cumLen + u * L;
      }
      cumLen += L;
    }

    return bestT;
  };

  return points
    .map((p) => ({ pt: [p[0], p[1]], param: projectParam(p) }))
    .sort((a, b) => a.param - b.param)
    .map((item) => item.pt);
}

/**
 * Find the nearest point index within `30` canvas pixels of `clickPt`.
 * Exact port of Python `get_nearest_point_index` (lines 1723–1728).
 *
 * @param {Array<[number, number]>} points
 * @param {[number, number]} clickPt
 * @param {number} scale - Current canvas zoom scale
 * @returns {number|null}
 */
export function getNearestPointIndex(points, clickPt, scale) {
  if (!points || points.length === 0) return null;

  let minIdx = 0;
  let minDist = Infinity;

  for (let i = 0; i < points.length; i++) {
    const d = Math.hypot(points[i][0] - clickPt[0], points[i][1] - clickPt[1]);
    if (d < minDist) {
      minDist = d;
      minIdx = i;
    }
  }

  return (minDist * scale) < 30 ? minIdx : null;
}

/**
 * Compute linear centimetre coordinates for all graduation marks on a reference scale
 * given two reference indices and their physical distance in cm.
 * Exact port of Python `execute_calibration` (lines 1732–1743).
 *
 * @param {number} numPoints
 * @param {number} idx1
 * @param {number} idx2
 * @param {number} distCm
 * @returns {number[]}
 */
export function computeCalibratedCmCoords(numPoints, idx1, idx2, distCm) {
  const numIntervals = Math.abs(idx2 - idx1);
  if (numIntervals <= 0) {
    throw new Error('Calibration indices must be distinct.');
  }
  if (!Number.isFinite(distCm) || distCm <= 0) {
    throw new Error('Calibration distance must be positive.');
  }

  const stepCm = distCm / numIntervals;
  const cmCoords = new Array(numPoints);
  for (let i = 0; i < numPoints; i++) {
    cmCoords[i] = Math.fround(i * stepCm);
  }
  return cmCoords;
}

/**
 * Piecewise-linear 1D interpolation matching `numpy.interp(xVals, xp, fp)`.
 * Assumes `xp` is monotonically non-decreasing.
 *
 * @param {Float64Array|Array<number>} xVals
 * @param {Array<number>|Float32Array} xp
 * @param {Array<number>|Float32Array} fp
 * @returns {Float64Array}
 */
export function interp1D(xVals, xp, fp) {
  const m = xVals.length;
  const n = xp.length;
  const out = new Float64Array(m);
  if (n === 0 || m === 0) return out;
  if (n === 1) {
    out.fill(fp[0]);
    return out;
  }

  let k = 0;
  for (let j = 0; j < m; j++) {
    const x = xVals[j];
    if (x <= xp[0]) {
      out[j] = fp[0];
      continue;
    }
    if (x >= xp[n - 1]) {
      out[j] = fp[n - 1];
      continue;
    }
    while (k < n - 2 && xp[k + 1] < x) {
      k++;
    }
    while (k > 0 && xp[k] > x) {
      k--;
    }
    const x0 = xp[k];
    const x1 = xp[k + 1];
    const denom = x1 - x0;
    const t = denom !== 0 ? (x - x0) / denom : 0;
    out[j] = fp[k] + t * (fp[k + 1] - fp[k]);
  }

  return out;
}

/**
 * Compute output dimensions, target pixel density (`pxPerCm`), and bilinear
 * `cv.remap` coordinate maps from two calibrated reference scales.
 * Based on Python `rectify()`, using matched endpoints even on unequal spans.
 *
 * @param {{ points: Array<[number, number]>, cmCoords?: number[], cm_coords?: number[] }} lineA
 * @param {{ points: Array<[number, number]>, cmCoords?: number[], cm_coords?: number[] }} lineB
 * @returns {{
 *   outW: number,
 *   outH: number,
 *   targetPxCm: number,
 *   minCm: number,
 *   maxCm: number,
 *   mapX: Float32Array,
 *   mapY: Float32Array,
 * }}
 */
export function computeRectificationGeometry(lineA, lineB, maps = true) {
  const ptsA = lineA?.points || [];
  const ptsB = lineB?.points || [];
  const rawCmA = lineA?.cmCoords || lineA?.cm_coords || [];
  const rawCmB = lineB?.cmCoords || lineB?.cm_coords || [];

  if (ptsA.length < 2 || ptsB.length < 2 || rawCmA.length < 2 || rawCmB.length < 2) {
    throw new Error('Both reference scales need at least 2 calibrated points.');
  }

  for (const [points, cm] of [[ptsA,rawCmA],[ptsB,rawCmB]]) {
    if (points.length !== cm.length || !cm.every((c,i) => Number.isFinite(c) && (!i || c > cm[i-1])) ||
        !points.every(q => q.length === 2 && q.every(Number.isFinite))) throw Error('Invalid scale marks.');
  }
  const ptsAx = Float32Array.from(ptsA, (p) => p[0]);
  const ptsAy = Float32Array.from(ptsA, (p) => p[1]);
  const ptsBx = Float32Array.from(ptsB, (p) => p[0]);
  const ptsBy = Float32Array.from(ptsB, (p) => p[1]);
  const cmA = Float32Array.from(rawCmA);
  const cmB = Float32Array.from(rawCmB);

  const maxCm = Math.min(cmA[cmA.length - 1], cmB[cmB.length - 1]);
  const minCm = Math.max(cmA[0], cmB[0]);
  const totalCmW = maxCm - minCm;
  if (!(totalCmW > 0)) {
    throw new Error('Invalid overlapping scale range.');
  }

  let distPxA = 0;
  for (let i = 0; i < ptsA.length - 1; i++) {
    distPxA += Math.hypot(ptsAx[i + 1] - ptsAx[i], ptsAy[i + 1] - ptsAy[i]);
  }
  let distPxB = 0;
  for (let i = 0; i < ptsB.length - 1; i++) {
    distPxB += Math.hypot(ptsBx[i + 1] - ptsBx[i], ptsBy[i + 1] - ptsBy[i]);
  }

  const spanA = cmA[cmA.length - 1] - cmA[0];
  const spanB = cmB[cmB.length - 1] - cmB[0];
  if (!(spanA > 0) || !(spanB > 0)) {
    throw new Error('Invalid reference scale centimetre span.');
  }

  const pxPerCmA = distPxA / spanA;
  const pxPerCmB = distPxB / spanB;
  const targetPxCm = (pxPerCmA + pxPerCmB) / 2.0;

  const outW = Math.round(totalCmW * targetPxCm);
  // The interpolation arrays only need one row. Validate the width first,
  // then measure height from corresponding positions on the shared interval.
  if (outW < 2) throw Error('Insufficient overlapping scale range.');
  checkDimensions(outW,1,true);
  checkScale(outW,targetPxCm);
  // target_cm_x = np.linspace(min_cm, max_cm, out_w)
  const targetCmX = new Float64Array(outW);
  const stepX = totalCmW / (outW - 1);
  for (let j = 0; j < outW; j++) targetCmX[j] = minCm + j * stepX;

  const mapXA = interp1D(targetCmX, cmA, ptsAx);
  const mapYA = interp1D(targetCmX, cmA, ptsAy);
  const mapXB = interp1D(targetCmX, cmB, ptsBx);
  const mapYB = interp1D(targetCmX, cmB, ptsBy);

  // Using the tips of unequal scales would include a diagonal outside
  // the rectified strip and stretch every measured length in the y direction.
  const separation = j => Math.hypot(mapXB[j]-mapXA[j], mapYB[j]-mapYA[j]);
  const outH = Math.round((separation(0) + separation(outW-1)) / 2);
  if (outH < 2) throw Error('Insufficient separation between scales.');
  checkDimensions(outW,outH,true);

  // Check both ends of each strip before allocating the dense maps.
  // A sign change in the Jacobian means that the grid folds over itself.
  let direction;
  for (let j=1; j<outW; j++) {
    for (const [x,y] of [[mapXA,mapYA],[mapXB,mapYB]]) {
      for (const k of [j-1,j]) {
        const det = (x[j]-x[j-1])*(mapYB[k]-mapYA[k]) - (y[j]-y[j-1])*(mapXB[k]-mapXA[k]);
        direction ??= Math.sign(det);
        if (!(det*direction > 0)) throw Error('Crossing or reversed reference scales.');
      }
    }
  }
  function fill(mapX,mapY,start,rows) {
    for (let i=0; i<rows; i++) {
      const v = outH === 1 ? 0 : (start+i)/(outH-1);
      const offset = i*outW;
      for (let j=0; j<outW; j++) {
        mapX[offset+j] = (1-v)*mapXA[j]+v*mapXB[j];
        mapY[offset+j] = (1-v)*mapYA[j]+v*mapYB[j];
      }
    }
  }
  const geometry = {outW,outH,targetPxCm,minCm,maxCm};
  if (!maps) return {...geometry,fill};
  const mapX = new Float32Array(outW*outH), mapY = new Float32Array(outW*outH);
  fill(mapX,mapY,0,outH);
  return {...geometry,mapX,mapY};
}

/**
 * With one scale only the along-scale deformation is identifiable. Extend
 * perpendicular to its end-to-end chord at constant mean pixel density.
 * Use the same normal at every mark so adjacent strips cannot cross.
 */
export function singleScaleOptions(line, width, height) {
  checkDimensions(width, height);
  const pts = line?.points, cm = line?.cmCoords ?? line?.cm_coords;
  if (!pts || pts.length < 2 || pts.length !== cm?.length ||
      !cm.every((c,i) => Number.isFinite(c) && (!i || c > cm[i-1]))) {
    throw Error('Invalid calibration.');
  }
  const last = pts.length - 1;
  const dx = pts[last][0] - pts[0][0], dy = pts[last][1] - pts[0][1];
  const chord = Math.hypot(dx,dy);
  if (Math.abs(dy) >= Math.abs(dx)) throw Error('A horizontal reference scale is required.');
  const reverse = dx < 0;
  const sign = reverse ? -1 : 1;
  // Positive offsets go towards the bottom of the original photo.
  const nx = -sign * dy / chord;
  const ny = sign * dx / chord;
  const reach = (p, n, size) => n > 0 ? (size-1-p)/n : n < 0 ? -p/n : Infinity;
  let positive = Infinity, negative = Infinity, arc = 0;
  for (const [i,[x,y]] of pts.entries()) {
    if (!(x >= 0 && x <= width-1 && y >= 0 && y <= height-1)) throw Error('Invalid mark.');
    if (i) {
      const sx = x - pts[i-1][0], sy = y - pts[i-1][1];
      if (!(sx*dx + sy*dy > 0)) throw Error('Repeated or reversed scale mark.');
      arc += Math.hypot(sx,sy);
    }
    // Linear interpolation stays inside the photo if both endpoints do.
    positive = Math.min(positive, reach(x,nx,width), reach(y,ny,height));
    negative = Math.min(negative, reach(x,-nx,width), reach(y,-ny,height));
  }
  const sides = {below:Math.floor(positive), above:Math.floor(negative)};
  const span = Math.round(arc);
  if (span < 2 || !Object.values(sides).some(v => v >= 2)) throw Error('Insufficient image area.');
  return {sides, reverse, span, nx, ny, cm, targetPxCm:span/(cm[last]-cm[0])};
}

export function computeSingleScaleGeometry(line, width, height, side) {
  const {sides, reverse, span, nx, ny, cm, targetPxCm} = singleScaleOptions(line,width,height);
  const depth = sides[side];
  if (!Number.isInteger(depth) || depth < 2) throw Error('Invalid side of reference scale.');
  const outW = span, outH = depth;
  checkDimensions(outW,outH,true);
  checkScale(outW,targetPxCm);
  const samples = Float64Array.from({length:span}, (_,i) => cm[0] + (i+0.5)/targetPxCm);
  const xs = interp1D(samples,cm,line.points.map(p => p[0]));
  const ys = interp1D(samples,cm,line.points.map(p => p[1]));
  if (reverse) { xs.reverse(); ys.reverse(); }
  const origin = side === 'above' ? -depth : 1;
  function fill(mapX,mapY,start,rows) {
    for (let r=0; r<rows; r++) {
      const offset = origin + start + r;
      for (let x=0; x<outW; x++) {
        const i = r*outW+x;
        mapX[i] = xs[x]+nx*offset;
        mapY[i] = ys[x]+ny*offset;
      }
    }
  }
  return {outW,outH,targetPxCm,fill};
}

/**
 * Execute perspective rectification using OpenCV.js `cv.remap(..., INTER_CUBIC)`.
 * Converts RGBA -> BGR before remapping and BGR -> RGBA afterwards so
 * out-of-bounds pixels match Python `cv2.remap(BGR)` `(0, 0, 0)` with opaque alpha.
 *
 * @param {any} cv
 * @param {Uint8ClampedArray|Uint8Array} rgbaData
 * @param {number} width
 * @param {number} height
 * @param {object} lineA
 * @param {object|undefined} lineB
 * @param {string|null} side Side to keep when using just lineA.
 * @returns {{ rgbaData: Uint8ClampedArray, width: number, height: number, pxPerCm: number }}
 */
export function rectifyImage(cv, rgbaData, width, height, lineA, lineB, side = null) {
  checkDimensions(width,height);
  if (side && lineB) throw Error('Choose one rectification method.');
  for (const line of side ? [lineA] : [lineA,lineB]) {
    if (line.points.some(([x,y]) => x<0 || y<0 || x>=width || y>=height))
      throw Error('Reference mark outside the source image.');
  }
  const {outW,outH,targetPxCm,fill} = side
    ? computeSingleScaleGeometry(lineA,width,height,side)
    : computeRectificationGeometry(lineA,lineB,false);
  const output = new Uint8ClampedArray(outW*outH*4);
  const bgr = rgbaToBgrMat(cv,rgbaData,width,height);
  const x = new cv.Mat(), y = new cv.Mat(), dst = new cv.Mat(), rgba = new cv.Mat();
  try {
    // Limit temporary storage to a strip. Keep the full source for cubic interpolation.
    const border = new cv.Scalar(0,0,0);
    for (let start=0; start<outH; start+=256) {
      const rows = Math.min(256,outH-start);
      x.create(rows,outW,cv.CV_32FC1);
      y.create(rows,outW,cv.CV_32FC1);
      fill(x.data32F,y.data32F,start,rows);
      cv.remap(bgr,dst,x,y,cv.INTER_CUBIC,cv.BORDER_CONSTANT,border);
      cv.cvtColor(dst,rgba,cv.COLOR_BGR2RGBA);
      output.set(rgba.data,4*outW*start);
    }
    return {rgbaData:output,width:outW,height:outH,pxPerCm:targetPxCm};
  } finally {
    for (const m of [bgr,x,y,dst,rgba]) m.delete();
  }
}
