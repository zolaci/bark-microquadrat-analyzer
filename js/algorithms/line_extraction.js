/**
 * js/algorithms/line_extraction.js — W3+W4+W5 v50 Patch Line Extraction
 *
 * Exact port of `_extract_patch_spine` (lines 3105–3382) and `_is_line_in_mask` (lines 3091–3103)
 * from `microquadrat_analyzer_-_ridge_detection_v50.py`.
 *
 * @module algorithms/line_extraction
 */

import {
  SPINE_BRANCH_ELONGATION,
  SPINE_BRANCH_SEARCH_PIXELS,
  SPINE_CENTER_POWER,
  SPINE_FRAME_EXIT_MIN_CM,
  SPINE_FRAME_TOL_PX,
  SPINE_MAX_BRANCHES,
  SPINE_MAX_FRAME_ARMS,
} from '../config/line_settings.js';
import {
  lineDijkstra,
  lineDt,
  lineFarthest,
  lineSweep,
  lineTrace,
} from './line_core.js';
import {
  lineFrameRuns,
  lineSnapToFrame,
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
 * Python 3 banker's rounding (`int(round(x))`).
 *
 * @param {number} x
 * @returns {number}
 */
function _pyRound(x) {
  const n = Math.floor(x);
  const diff = x - n;
  if (diff > 0.5) return n + 1;
  if (diff < 0.5) return n;
  return (n % 2 === 0) ? n : n + 1;
}

/**
 * Median of a non-empty Float64Array (matches `np.median`).
 *
 * @param {Float64Array} arr
 * @returns {number}
 */
function _medianFloat64(arr) {
  const sorted = Float64Array.from(arr).sort();
  const n = sorted.length;
  const mid = n >> 1;
  if (n % 2 === 1) return sorted[mid];
  return 0.5 * (sorted[mid - 1] + sorted[mid]);
}

/**
 * Downsample a 0/1 mask to (wc, hc) using OpenCV `INTER_AREA` on 0/255 values
 * and threshold at >= 96, matching Python:
 * `(cv2.resize(mask * 255, (wc, hc), interpolation=cv2.INTER_AREA) >= 96).astype(np.uint8)`.
 *
 * @param {any} cv
 * @param {Uint8Array} mask
 * @param {number} w
 * @param {number} h
 * @param {number} wc
 * @param {number} hc
 * @returns {Uint8Array}
 */
function _resizeMaskArea(cv, mask, w, h, wc, hc) {
  const scaled = new Uint8Array(w * h);
  for (let i = 0; i < scaled.length; i++) {
    scaled[i] = mask[i] > 0 ? 255 : 0;
  }
  const srcMat = cv.matFromArray(h, w, cv.CV_8UC1, scaled);
  const dstMat = new cv.Mat();
  try {
    cv.resize(srcMat, dstMat, new cv.Size(wc, hc), 0, 0, cv.INTER_AREA);
    const data = dstMat.data;
    const out = new Uint8Array(wc * hc);
    for (let i = 0; i < out.length; i++) {
      out[i] = data[i] >= 96 ? 1 : 0;
    }
    return out;
  } finally {
    srcMat.delete();
    dstMat.delete();
  }
}

/**
 * Extract centred line for one binary patch crop (W3 + W4 frame exits + W5 side branches).
 *
 * @param {any} cv - Initialized OpenCV.js instance
 * @param {Uint8Array} compCrop - Row-major w*h binary mask (>0 is patch)
 * @param {number} w
 * @param {number} h
 * @param {number} minLenPx
 * @param {[number, number, number, number]|null} [frameInfo=null] - [x0, y0, imageWidth, imageHeight]
 * @param {number} [pxcm=0] - Pixels per cm (self.current_pxcm in Python)
 * @param {object|null} [settings=null] - Optional override for spine_settings constants
 * @returns {{ segments: Array<Array<[number, number]>>, angleDeg: number, aspectRatio: number }}
 */
export function tracePatchLine(cv, compCrop, w, h, minLenPx, frameInfo = null, pxcm = 0, settings = null) {
  const maxBranches = settings?.SPINE_MAX_BRANCHES ?? SPINE_MAX_BRANCHES;
  const branchElongation = settings?.SPINE_BRANCH_ELONGATION ?? SPINE_BRANCH_ELONGATION;
  const branchSearchPixels = settings?.SPINE_BRANCH_SEARCH_PIXELS ?? SPINE_BRANCH_SEARCH_PIXELS;
  const centerPower = settings?.SPINE_CENTER_POWER ?? SPINE_CENTER_POWER;
  const frameTolPx = settings?.SPINE_FRAME_TOL_PX ?? SPINE_FRAME_TOL_PX;
  const frameExitMinCm = settings?.SPINE_FRAME_EXIT_MIN_CM ?? SPINE_FRAME_EXIT_MIN_CM;
  const maxFrameArms = settings?.SPINE_MAX_FRAME_ARMS ?? SPINE_MAX_FRAME_ARMS;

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

  const tol = Math.trunc(frameTolPx);
  /** @type {[boolean, boolean, boolean, boolean]} */
  const flags = frameInfo !== null
    ? [
        frameInfo[0] <= tol,
        frameInfo[1] <= tol,
        frameInfo[0] + w >= frameInfo[2] - tol,
        frameInfo[1] + h >= frameInfo[3] - tol,
      ]
    : [false, false, false, false];

  const runsAll = lineFrameRuns(mask, w, h, flags, tol);
  const sides = ['L', 'T', 'R', 'B'];
  /** @type {[boolean, boolean, boolean, boolean]} */
  const openFlags = [
    Boolean(flags[0]) && !runsAll.some((r) => r.hug && r.side === sides[0]),
    Boolean(flags[1]) && !runsAll.some((r) => r.hug && r.side === sides[1]),
    Boolean(flags[2]) && !runsAll.some((r) => r.hug && r.side === sides[2]),
    Boolean(flags[3]) && !runsAll.some((r) => r.hug && r.side === sides[3]),
  ];
  const runs = runsAll.filter((r) => !r.hug);

  const dt = lineDt(cv, mask, w, h, openFlags);

  // The legacy floor overwhelms distance weighting in broad patches.
  // Keep the medial preference even when the centre is tens of pixels deep.
  const floor = settings?.refineLines ? 0.00005 : 0.02;
  const centreCost = new Float64Array(total);
  let maxRaw = 0.0;
  for (let p = 0; p < total; p++) {
    const rc = 1.0 / Math.pow(dt[p] + 0.5, centerPower);
    centreCost[p] = rc;
    if (rc > maxRaw) maxRaw = rc;
  }
  for (let p = 0; p < total; p++) {
    centreCost[p] = floor + centreCost[p] / maxRaw;
  }

  // 1) Two tips of the patch
  const midIdx = fgCount >> 1;
  /** @type {[number, number]} */
  const seed = [xs[midIdx], ys[midIdx]];
  const d0 = lineSweep(mask, w, h, [seed]);
  const tipA = lineFarthest(d0, w).point;
  const dA = lineSweep(mask, w, h, [tipA]);
  const { point: tipB, dist: geoLen } = lineFarthest(dA, w);

  if (geoLen < minLenPx) {
    return { segments: [], angleDeg, aspectRatio };
  }

  // 2) Frame snapping of the two tips
  let endA = tipA;
  let endB = tipB;
  /** @type {Array<any>} */
  let usedRuns = [];
  const runA = lineSnapToFrame(tipA, runs, w, h, tol);
  const runB = lineSnapToFrame(tipB, runs, w, h, tol);
  if (!(runA !== null && runB !== null && runA === runB)) {
    if (runA !== null) {
      endA = runA.center;
      usedRuns.push(runA);
    }
    if (runB !== null) {
      endB = runB.center;
      usedRuns.push(runB);
    }
    const rawSep = Math.hypot(tipA[0] - tipB[0], tipA[1] - tipB[1]);
    const newSep = Math.hypot(endA[0] - endB[0], endA[1] - endB[1]);
    if (newSep < Math.max(minLenPx, 0.5 * rawSep)) {
      endA = tipA;
      endB = tipB;
      usedRuns = [];
    }
  }

  // 3) Centred path between the two ends
  const { parent } = lineDijkstra(mask, w, h, centreCost, [endA], endB, true);
  const mainPath = lineTrace(parent, w, endB);
  const lineMask = new Uint8Array(total);
  for (let i = 0; i < mainPath.length; i++) {
    const pt = mainPath[i];
    lineMask[pt[1] * w + pt[0]] = 1;
  }
  const rawPaths = [mainPath];
  /** @type {Array<[number, number]>} */
  const extraSources = [];
  for (const r of usedRuns) {
    for (let i = 0; i < r.pixels.length; i++) {
      extraSources.push(r.pixels[i]);
    }
  }

  // 3b) v48: exits through the picture frame
  if (maxBranches > 0 && frameExitMinCm > 0 && runs.length > 0) {
    const pxcmVal = Number(pxcm) || 0;
    const exitMin = pxcmVal > 0
      ? Math.max(6.0, frameExitMinCm * pxcmVal)
      : Math.max(6.0, 0.5 * minLenPx);
    const todo = runs.filter((r) => (r.b - r.a + 1) >= exitMin);
    todo.sort((r1, r2) => (r2.b - r2.a) - (r1.b - r1.a));

    const maxArms = Math.trunc(maxFrameArms);
    let nArms = 0;
    for (const r of todo) {
      if (nArms >= maxArms) break;
      let alreadyTouches = false;
      for (let i = 0; i < r.pixels.length; i++) {
        const [px, py] = r.pixels[i];
        if (lineMask[py * w + px] > 0) {
          alreadyTouches = true;
          break;
        }
      }
      if (alreadyTouches) continue;

      /** @type {[number, number]} */
      const endF = [Math.trunc(r.center[0]), Math.trunc(r.center[1])];
      /** @type {Array<[number, number]>} */
      const fullSrc = [];
      for (let y = 0; y < h; y++) {
        const rowOff = y * w;
        for (let x = 0; x < w; x++) {
          if (lineMask[rowOff + x] > 0) {
            fullSrc.push([x, y]);
          }
        }
      }
      const { parent: parF } = lineDijkstra(mask, w, h, centreCost, fullSrc, endF, true);
      let pNew = lineTrace(parF, w, endF);
      if (pNew.length < 2) continue;

      // Is the start a free end of an existing line (not an end that already sits on the frame)?
      let extIdx = -1;
      let extFirst = false;
      let bestD = 1e18;
      for (let i = 0; i < rawPaths.length; i++) {
        const rp = rawPaths[i];
        const ends = [
          [true, rp[0]],
          [false, rp[rp.length - 1]],
        ];
        for (let ei = 0; ei < 2; ei++) {
          const isFirst = /** @type {boolean} */ (ends[ei][0]);
          const pt = /** @type {[number, number]} */ (ends[ei][1]);
          if (lineSnapToFrame([Math.trunc(pt[0]), Math.trunc(pt[1])], runsAll, w, h, tol) !== null) {
            continue;
          }
          const d = Math.hypot(pt[0] - pNew[0][0], pt[1] - pNew[0][1]);
          if (d < bestD) {
            bestD = d;
            extIdx = i;
            extFirst = isFirst;
          }
        }
      }

      if (extIdx !== -1 && bestD <= 4.0) {
        const rp = rawPaths[extIdx];
        const e = extFirst ? rp[0] : rp[rp.length - 1];
        if (bestD > 0.0) {
          const { parent: parE } = lineDijkstra(
            mask,
            w,
            h,
            centreCost,
            [[Math.trunc(e[0]), Math.trunc(e[1])]],
            endF,
            true,
          );
          pNew = lineTrace(parE, w, endF);
        }
        if (pNew.length >= 2) {
          if (extFirst) {
            rawPaths[extIdx] = pNew.slice(1).reverse().concat(rp);
          } else {
            rawPaths[extIdx] = rp.concat(pNew.slice(1));
          }
        } else {
          continue;
        }
      } else {
        rawPaths.push(pNew.slice().reverse());
      }

      for (let i = 0; i < pNew.length; i++) {
        const [px, py] = pNew[i];
        lineMask[py * w + px] = 1;
      }
      for (let i = 0; i < r.pixels.length; i++) {
        extraSources.push(r.pixels[i]);
      }
      usedRuns.push(r);
      nArms++;
    }
  }

  // 4) Side branches: only where the patch really splits into arms
  const maxBranchesInt = Math.trunc(maxBranches);
  if (maxBranchesInt > 0) {
    const minBranch = Math.max(minLenPx * 0.5, 8.0);
    const fs = Math.max(1, Math.ceil(Math.sqrt(fgCount / Number(branchSearchPixels))));

    let wc, hc, maskC, dtC, costC, runsC, tolC;
    if (fs === 1) {
      wc = w;
      hc = h;
      maskC = mask;
      dtC = dt;
      costC = centreCost;
      runsC = runs;
      tolC = tol;
    } else {
      wc = Math.max(2, _pyRound(w / fs));
      hc = Math.max(2, _pyRound(h / fs));
      maskC = _resizeMaskArea(cv, mask, w, h, wc, hc);
      tolC = Math.max(1, _pyRound(tol / fs));
      runsC = lineFrameRuns(maskC, wc, hc, flags, tolC).filter((r) => !r.hug);
      dtC = lineDt(cv, maskC, wc, hc, openFlags);
      const totalC = wc * hc;
      costC = new Float64Array(totalC);
      let maxRawC = 0.0;
      for (let p = 0; p < totalC; p++) {
        const rc = 1.0 / Math.pow(dtC[p] + 0.5, centerPower);
        costC[p] = rc;
        if (rc > maxRawC) maxRawC = rc;
      }
      const denomC = Math.max(1e-9, maxRawC);
      for (let p = 0; p < totalC; p++) {
        costC[p] = floor + costC[p] / denomC;
      }
    }

    const sx = w / wc;
    const sy = h / hc;
    const scale = 0.5 * (sx + sy);

    /**
     * @param {[number, number]} p
     * @returns {[number, number]}
     */
    const toC = (p) => [
      Math.min(wc - 1, Math.trunc(p[0] / sx)),
      Math.min(hc - 1, Math.trunc(p[1] / sy)),
    ];

    /** @type {number[]} */
    const xsC = [];
    /** @type {number[]} */
    const ysC = [];
    for (let y = 0; y < hc; y++) {
      const rowOff = y * wc;
      for (let x = 0; x < wc; x++) {
        if (maskC[rowOff + x] > 0) {
          xsC.push(x);
          ysC.push(y);
        }
      }
    }

    const lineC = new Uint8Array(wc * hc);
    for (const pth of rawPaths) {
      for (let i = 0; i < pth.length; i++) {
        const [cx, cy] = toC(pth[i]);
        lineC[cy * wc + cx] = 1;
      }
    }

    /** @type {Array<[number, number]>} */
    const extraC = [];
    const extraSeen = new Set();
    for (let i = 0; i < extraSources.length; i++) {
      const pt = toC(extraSources[i]);
      const key = pt[1] * wc + pt[0];
      if (!extraSeen.has(key)) {
        extraSeen.add(key);
        extraC.push(pt);
      }
    }

    let nBranches = 0;
    for (let attempt = 0; attempt < maxBranchesInt * 2; attempt++) {
      if (nBranches >= maxBranchesInt) break;

      /** @type {Array<[number, number]>} */
      const srcC = [];
      for (let y = 0; y < hc; y++) {
        const rowOff = y * wc;
        for (let x = 0; x < wc; x++) {
          if (lineC[rowOff + x] > 0) {
            srcC.push([x, y]);
          }
        }
      }

      const dS = lineSweep(maskC, wc, hc, srcC.concat(extraC));
      const { point: tipC, dist: dmaxC } = lineFarthest(dS, wc);
      if (dmaxC * scale < minBranch) break;

      const runT = lineSnapToFrame(tipC, runsC, wc, hc, tolC);
      const endC = runT !== null ? runT.center : tipC;
      const { parent: parB } = lineDijkstra(maskC, wc, hc, costC, srcC, endC, true);
      const bpathC = lineTrace(parB, wc, endC).reverse(); // tip -> line

      let isBranch = false;
      if (bpathC.length >= 2) {
        const prof = new Float64Array(bpathC.length);
        for (let i = 0; i < bpathC.length; i++) {
          const [px, py] = bpathC[i];
          prof[i] = dtC[py * wc + px] * scale;
        }
        let armLen = 0.0;
        for (let i = 1; i < bpathC.length; i++) {
          armLen += Math.hypot(bpathC[i][0] - bpathC[i - 1][0], bpathC[i][1] - bpathC[i - 1][1]);
        }
        armLen *= scale;
        const armWidth = 2.0 * _medianFloat64(prof);
        const protrusion = armLen - prof[prof.length - 1];
        isBranch = protrusion >= Math.max(minBranch, branchElongation * armWidth);
      }

      if (!isBranch) {
        const rad = Math.max(dmaxC * 0.6, 2.0);
        const radSq = rad * rad;
        for (let i = 0; i < xsC.length; i++) {
          const dx = xsC[i] - tipC[0];
          const dy = ysC[i] - tipC[1];
          if (dx * dx + dy * dy <= radSq) {
            extraC.push([xsC[i], ysC[i]]);
          }
        }
        extraC.push([Math.trunc(tipC[0]), Math.trunc(tipC[1])]);
        continue;
      }

      /** @type {Array<[number, number]>} */
      let bpath;
      if (fs === 1) {
        bpath = bpathC;
      } else {
        /** @type {[number, number]} */
        const tipF = [
          Math.min(w - 1, Math.trunc((tipC[0] + 0.5) * sx)),
          Math.min(h - 1, Math.trunc((tipC[1] + 0.5) * sy)),
        ];
        let runF = null;
        if (runT !== null) {
          runF = lineSnapToFrame(tipF, runs, w, h, tol + Math.ceil(scale));
        }
        /** @type {[number, number]|null} */
        let endF = null;
        if (runF !== null) {
          endF = runF.center;
        } else {
          const r = Math.ceil(scale) + 1;
          const y0_ = Math.max(0, tipF[1] - r);
          const y1_ = Math.min(h, tipF[1] + r + 1);
          const x0_ = Math.max(0, tipF[0] - r);
          const x1_ = Math.min(w, tipF[0] + r + 1);
          let bestD2 = Infinity;
          for (let yy = y0_; yy < y1_; yy++) {
            const rowOff = yy * w;
            for (let xx = x0_; xx < x1_; xx++) {
              if (mask[rowOff + xx] > 0) {
                const d2 = (yy - tipF[1]) * (yy - tipF[1]) + (xx - tipF[0]) * (xx - tipF[0]);
                if (d2 < bestD2) {
                  bestD2 = d2;
                  endF = [xx, yy];
                }
              }
            }
          }
        }
        bpath = [];
        if (endF !== null) {
          /** @type {Array<[number, number]>} */
          const fullSrc = [];
          for (let y = 0; y < h; y++) {
            const rowOff = y * w;
            for (let x = 0; x < w; x++) {
              if (lineMask[rowOff + x] > 0) {
                fullSrc.push([x, y]);
              }
            }
          }
          const { parent: parF } = lineDijkstra(mask, w, h, centreCost, fullSrc, endF, true);
          bpath = lineTrace(parF, w, endF).reverse();
        }
      }

      if (bpath.length >= 2) {
        rawPaths.push(bpath);
        for (let i = 0; i < bpath.length; i++) {
          const [px, py] = bpath[i];
          lineMask[py * w + px] = 1;
        }
      }
      for (let i = 0; i < bpathC.length; i++) {
        const [px, py] = bpathC[i];
        lineC[py * wc + px] = 1;
      }
      if (runT !== null) {
        for (let i = 0; i < runT.pixels.length; i++) {
          extraC.push(runT.pixels[i]);
        }
      }
      nBranches++;
    }
  }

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
    let seg = _approxPolyDP(cv, p, epsilon);
    if (settings?.refineLines && seg.some((pt, i) => i && !isLineInMask(seg[i-1], pt, mask, w, h))) {
      // Simplification can cut a bend across a neighbouring class.
      seg = p;
    }

    if (_polylineLength(seg) > minOutLen) {
      segments.push(seg);
    }
  }

  return { segments, angleDeg, aspectRatio };
}
