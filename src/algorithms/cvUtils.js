/**
 * algorithms/cvUtils.js — Shared OpenCV.js Mat conversion, mask, PCA, and BFS helpers
 *
 * All functions are pure (no DOM, no AppState) and manage OpenCV Mat lifetimes
 * explicitly via try/finally blocks.
 *
 * @module algorithms/cvUtils
 */

/**
 * Convert raw RGBA pixel buffer (from ImageData) into a CV_8UC3 BGR cv.Mat,
 * matching Python OpenCV's BGR channel ordering (`cv2.imread`).
 *
 * Caller owns the returned Mat and MUST call `.delete()` when finished.
 *
 * @param {any} cv
 * @param {Uint8ClampedArray|Uint8Array} rgbaData
 * @param {number} width
 * @param {number} height
 * @returns {any} CV_8UC3 BGR cv.Mat
 */
export function rgbaToBgrMat(cv, rgbaData, width, height) {
  const rgbaMat = new cv.Mat(height, width, cv.CV_8UC4);
  try {
    rgbaMat.data.set(rgbaData);
    const bgrMat = new cv.Mat();
    cv.cvtColor(rgbaMat, bgrMat, cv.COLOR_RGBA2BGR);
    return bgrMat;
  } finally {
    rgbaMat.delete();
  }
}

/**
 * Copy a single-channel CV_8UC1 Mat into a detached Uint8Array.
 *
 * @param {any} mat - CV_8UC1 Mat
 * @returns {Uint8Array}
 */
export function matToUint8Array(mat) {
  return new Uint8Array(mat.data);
}

/**
 * Create a single-channel CV_8UC1 Mat from a Uint8Array.
 * Caller owns the returned Mat and MUST call `.delete()`.
 *
 * @param {any} cv
 * @param {Uint8Array} data
 * @param {number} width
 * @param {number} height
 * @returns {any} CV_8UC1 Mat
 */
export function uint8ArrayToMat(cv, data, width, height) {
  const mat = new cv.Mat(height, width, cv.CV_8UC1);
  mat.data.set(data);
  return mat;
}

/**
 * Count non-zero pixels in a single-channel Uint8Array mask.
 *
 * @param {Uint8Array} data
 * @returns {number}
 */
export function countNonZeroUint8(data) {
  let count = 0;
  for (let i = 0; i < data.length; i++) {
    if (data[i] !== 0) count++;
  }
  return count;
}

/**
 * Clamp a numeric value between min and max.
 *
 * @param {number} val
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

/**
 * Round a floating-point number to `decimals` decimal places (matching Python round()).
 *
 * @param {number} val
 * @param {number} decimals
 * @returns {number}
 */
export function roundTo(val, decimals) {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

/**
 * Exact JS port of Python `_is_line_in_mask(p1, p2, mask)` (line 2128).
 *
 * Returns true if every sampled point along the straight line segment
 * between `p1` and `p2` ([x, y]) lies inside `maskData` (value > 0).
 *
 * @param {[number, number]} p1
 * @param {[number, number]} p2
 * @param {Uint8Array} maskData - Row-major width*height binary mask
 * @param {number} width
 * @param {number} height
 * @returns {boolean}
 */
export function isLineInMask(p1, p2, maskData, width, height) {
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const dist = Math.hypot(dx, dy);
  const nSamples = Math.max(2, Math.ceil(dist) + 1);
  const denom = nSamples - 1;

  for (let s = 0; s < nSamples; s++) {
    const t = denom > 0 ? s / denom : 0;
    const ix = Math.round(p1[0] + dx * t);
    const iy = Math.round(p1[1] + dy * t);
    if (ix < 0 || ix >= width || iy < 0 || iy >= height) {
      return false;
    }
    if (maskData[iy * width + ix] === 0) {
      return false;
    }
  }
  return true;
}

/**
 * Compute 2D PCA matching `cv2.PCACompute2(pts, mean=None)` on N x 2 pixel coords.
 *
 * OpenCV `PCACompute2` computes the 2x2 covariance matrix divided by N (`COVAR_SCALE`),
 * then extracts eigenvalues (descending) and corresponding unit eigenvectors.
 *
 * @param {Float32Array|Float64Array|number[]} xs
 * @param {Float32Array|Float64Array|number[]} ys
 * @param {number} count
 * @returns {{ meanX: number, meanY: number, v1x: number, v1y: number, val1: number, val2: number, angleDeg: number, aspectRatio: number }}
 */
export function computePca2D(xs, ys, count) {
  if (count <= 0) {
    return {
      meanX: 0, meanY: 0,
      v1x: 1, v1y: 0,
      val1: 1e-5, val2: 1e-5,
      angleDeg: 0, aspectRatio: 1.0,
    };
  }

  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < count; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const meanX = sumX / count;
  const meanY = sumY / count;

  let cxx = 0;
  let cxy = 0;
  let cyy = 0;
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
  const disc = Math.hypot(diff, 2 * cxy);

  const rawVal1 = 0.5 * (trace + disc);
  const rawVal2 = 0.5 * (trace - disc);
  const val1 = Math.max(1e-5, rawVal1);
  const val2 = Math.max(1e-5, rawVal2);

  let v1x = 1;
  let v1y = 0;
  if (Math.abs(cxy) > 1e-12 || Math.abs(diff) > 1e-12) {
    if (cxx >= cyy) {
      const rx = 0.5 * (diff + disc);
      const ry = cxy;
      const norm = Math.hypot(rx, ry);
      if (norm > 1e-12) {
        v1x = rx / norm;
        v1y = ry / norm;
      }
    } else {
      const rx = cxy;
      const ry = 0.5 * (-diff + disc);
      const norm = Math.hypot(rx, ry);
      if (norm > 1e-12) {
        v1x = rx / norm;
        v1y = ry / norm;
      }
    }
  }

  const angleDeg = ((Math.atan2(v1y, v1x) * 180) / Math.PI + 180.0) % 180.0;
  const aspectRatio = Math.sqrt(val1 / val2);

  return { meanX, meanY, v1x, v1y, val1, val2, angleDeg, aspectRatio };
}

/**
 * Exact JS port of Python `_smooth_and_deisland_mask(mask, min_area, smooth_radius, bounding_mask=None)`
 * (lines 2040–2069).
 *
 * Removes foreground islands smaller than `minArea`, fills holes smaller than `minArea`
 * (optionally constrained to `boundingMaskMat`), and smooths boundaries using Gaussian blur + threshold(127).
 *
 * Caller owns the returned Mat and MUST call `.delete()`.
 *
 * @param {any} cv
 * @param {any} maskMat - CV_8UC1 (0 or 255)
 * @param {number} minArea - Minimum area in pixels
 * @param {number} smoothRadius - Gaussian kernel radius/size
 * @param {any|null} [boundingMaskMat=null] - Optional CV_8UC1 bounding mask
 * @returns {any} New CV_8UC1 Mat
 */
export function smoothAndDeislandMask(cv, maskMat, minArea, smoothRadius, boundingMaskMat = null) {
  const rows = maskMat.rows;
  const cols = maskMat.cols;

  if (cv.countNonZero(maskMat) === 0) {
    return maskMat.clone();
  }

  const labels = new cv.Mat();
  const stats = new cv.Mat();
  const centroids = new cv.Mat();
  const cleanMask = cv.Mat.zeros(rows, cols, cv.CV_8UC1);
  const invMask = new cv.Mat();
  const labelsInv = new cv.Mat();
  const statsInv = new cv.Mat();
  const centroidsInv = new cv.Mat();

  try {
    const numLabels = cv.connectedComponentsWithStats(maskMat, labels, stats, centroids, 8, cv.CV_32S);
    const keep = new Uint8Array(numLabels);
    const statsData = stats.data32S;
    for (let i = 1; i < numLabels; i++) {
      if (statsData[i * 5 + cv.CC_STAT_AREA] >= minArea) {
        keep[i] = 1;
      }
    }

    const labelData = labels.data32S;
    let cleanData = cleanMask.data;
    const total = rows * cols;
    for (let p = 0; p < total; p++) {
      if (keep[labelData[p]]) {
        cleanData[p] = 255;
      }
    }

    cv.bitwise_not(cleanMask, invMask);
    if (boundingMaskMat) {
      cv.bitwise_and(invMask, boundingMaskMat, invMask);
    }

    const numLabelsInv = cv.connectedComponentsWithStats(invMask, labelsInv, statsInv, centroidsInv, 8, cv.CV_32S);
    const fill = new Uint8Array(numLabelsInv);
    const statsInvData = statsInv.data32S;
    for (let i = 1; i < numLabelsInv; i++) {
      if (statsInvData[i * 5 + cv.CC_STAT_AREA] < minArea) {
        fill[i] = 1;
      }
    }

    cleanData = cleanMask.data;
    const labelInvData = labelsInv.data32S;
    for (let p = 0; p < total; p++) {
      if (fill[labelInvData[p]]) {
        cleanData[p] = 255;
      }
    }

    if (smoothRadius > 0) {
      let k = Math.trunc(smoothRadius);
      if (k % 2 === 0) k += 1;
      const blurred = new cv.Mat();
      const thresholded = new cv.Mat();
      try {
        cv.GaussianBlur(cleanMask, blurred, new cv.Size(k, k), 0);
        cv.threshold(blurred, thresholded, 127, 255, cv.THRESH_BINARY);
        return thresholded.clone();
      } finally {
        blurred.delete();
        thresholded.delete();
      }
    }

    return cleanMask.clone();
  } finally {
    labels.delete();
    stats.delete();
    centroids.delete();
    cleanMask.delete();
    invMask.delete();
    labelsInv.delete();
    statsInv.delete();
    centroidsInv.delete();
  }
}

const BFS_DX = [-1, -1, -1, 0, 0, 1, 1, 1];
const BFS_DY = [-1, 0, 1, -1, 1, -1, 0, 1];

/**
 * Exact JS port of `_bfs_to_target(start_pt, t_mask)` (lines 2385–2423)
 * using flat typed arrays (no object allocation per pixel).
 *
 * @param {[number, number]} startPt - [x, y] in crop coordinates
 * @param {Uint8Array} targetMask - width*height mask (>0 is target)
 * @param {Uint8Array} compCrop - width*height mask (>0 is traversable)
 * @param {number} width
 * @param {number} height
 * @returns {{ path: Array<[number, number]>|null, length: number }}
 */
export function bfsToTarget(startPt, targetMask, compCrop, width, height) {
  const sx = Math.round(startPt[0]);
  const sy = Math.round(startPt[1]);

  if (sx < 0 || sx >= width || sy < 0 || sy >= height) {
    return { path: null, length: Infinity };
  }
  const startIdx = sy * width + sx;
  if (compCrop[startIdx] === 0) {
    return { path: null, length: Infinity };
  }
  if (targetMask[startIdx] > 0) {
    return { path: [[sx, sy]], length: 0.0 };
  }

  const total = width * height;
  const visited = new Uint8Array(total);
  const parent = new Int32Array(total);
  parent.fill(-1);
  const queue = new Int32Array(total);

  let head = 0;
  let tail = 0;
  queue[tail++] = startIdx;
  visited[startIdx] = 1;

  let foundIdx = -1;
  while (head < tail) {
    const curIdx = queue[head++];
    if (targetMask[curIdx] > 0) {
      foundIdx = curIdx;
      break;
    }
    const cx = curIdx % width;
    const cy = (curIdx - cx) / width;

    for (let d = 0; d < 8; d++) {
      const nx = cx + BFS_DX[d];
      const ny = cy + BFS_DY[d];
      if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
        const nIdx = ny * width + nx;
        if (!visited[nIdx] && compCrop[nIdx] > 0) {
          visited[nIdx] = 1;
          parent[nIdx] = curIdx;
          queue[tail++] = nIdx;
        }
      }
    }
  }

  if (foundIdx === -1) {
    return { path: null, length: Infinity };
  }

  const revPath = [];
  let cur = foundIdx;
  while (cur !== startIdx && cur !== -1) {
    const px = cur % width;
    const py = (cur - px) / width;
    revPath.push([px, py]);
    cur = parent[cur];
  }
  revPath.push([sx, sy]);
  revPath.reverse();

  let plen = 0.0;
  for (let i = 1; i < revPath.length; i++) {
    plen += Math.hypot(revPath[i][0] - revPath[i - 1][0], revPath[i][1] - revPath[i - 1][1]);
  }

  return { path: revPath, length: plen };
}
