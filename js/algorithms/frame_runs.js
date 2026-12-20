/**
 * js/algorithms/frame_runs.js — W2 Picture-Frame Contact Rules
 *
 * Exact port of:
 *   _spine_frame_runs     (lines 308–362)
 *   _spine_snap_to_frame  (lines 542–560)
 * from `microquadrat_analyzer_-_ridge_detection_v50.py`.
 *
 * @module algorithms/frame_runs
 */

import { SPINE_FRAME_HUG_RATIO } from '../config/spine_settings.js';

/**
 * Compute median of a non-empty numeric array (matches `np.median`).
 *
 * @param {number[]} arr
 * @returns {number}
 */
function _median(arr) {
  const sorted = arr.slice().sort((a, b) => a - b);
  const n = sorted.length;
  const mid = n >> 1;
  if (n % 2 === 1) return sorted[mid];
  return 0.5 * (sorted[mid - 1] + sorted[mid]);
}

/**
 * Find uninterrupted contact runs along the picture frame edges.
 * Matches Python `_spine_frame_runs(mask, flags, tol)`.
 *
 * @param {Uint8Array} mask - Row-major w*h mask (>0 is patch)
 * @param {number} w
 * @param {number} h
 * @param {[boolean, boolean, boolean, boolean]} flags - [left, top, right, bottom]
 * @param {number} tol - SPINE_FRAME_TOL_PX
 * @returns {Array<{
 *   side: 'L'|'R'|'T'|'B',
 *   a: number,
 *   b: number,
 *   center: [number, number],
 *   pixels: Array<[number, number]>,
 *   hug: boolean,
 * }>}
 */
export function spineFrameRuns(mask, w, h, flags, tol) {
  /** @type {Array<any>} */
  const runs = [];

  /**
   * @param {'L'|'R'|'T'|'B'} side
   * @param {number} tdepth
   */
  const addSide = (side, tdepth) => {
    const isLR = side === 'L' || side === 'R';
    const edgeLen = isLR ? h : w;
    const maxDepth = isLR ? w : h;

    /**
     * @param {number} k - Position along frame edge [0..edgeLen-1]
     * @param {number} d - Depth from frame [0..maxDepth-1]
     * @returns {boolean}
     */
    const at = (k, d) => {
      if (side === 'L') return mask[k * w + d] > 0;
      if (side === 'R') return mask[k * w + (w - 1 - d)] > 0;
      if (side === 'T') return mask[d * w + k] > 0;
      return mask[(h - 1 - d) * w + k] > 0;
    };

    /**
     * @param {number} k
     * @param {number} d
     * @returns {[number, number]}
     */
    const toXY = (k, d) => {
      if (side === 'L') return [d, k];
      if (side === 'R') return [w - 1 - d, k];
      if (side === 'T') return [k, d];
      return [k, h - 1 - d];
    };

    // line[k] = any pixel in depth [0..tdepth]
    const line = new Uint8Array(edgeLen);
    for (let k = 0; k < edgeLen; k++) {
      for (let d = 0; d <= tdepth; d++) {
        if (at(k, d)) {
          line[k] = 1;
          break;
        }
      }
    }

    // Find uninterrupted runs [a, b]
    let k = 0;
    while (k < edgeLen) {
      if (!line[k]) {
        k++;
        continue;
      }
      const a = k;
      while (k + 1 < edgeLen && line[k + 1]) {
        k++;
      }
      const b = k;
      k++;

      const m = (a + b) >> 1;
      let depth0 = 0;
      for (let d = 0; d <= tdepth; d++) {
        if (at(m, d)) {
          depth0 = d;
          break;
        }
      }

      /** @type {Array<[number, number]>} */
      const px = [];
      const depths = [];
      for (let kk = a; kk <= b; kk++) {
        let s0 = 0;
        let foundS0 = false;
        for (let d = 0; d <= tdepth; d++) {
          if (at(kk, d)) {
            if (!foundS0) {
              s0 = d;
              foundS0 = true;
            }
            px.push(toXY(kk, d));
          }
        }
        let z = maxDepth - s0;
        for (let d = s0; d < maxDepth; d++) {
          if (!at(kk, d)) {
            z = d - s0;
            break;
          }
        }
        depths.push(z);
      }

      const depthMed = _median(depths);
      const hug = (b - a + 1) >= SPINE_FRAME_HUG_RATIO * Math.max(1.0, depthMed);

      runs.push({
        side,
        a,
        b,
        center: toXY(m, depth0),
        pixels: px,
        hug,
      });
    }
  };

  const tw = Math.min(tol, w - 1);
  const th = Math.min(tol, h - 1);
  if (flags[0]) addSide('L', tw);
  if (flags[2]) addSide('R', tw);
  if (flags[1]) addSide('T', th);
  if (flags[3]) addSide('B', th);

  return runs;
}

/**
 * If `tip` touches the picture frame within `tol` and lies inside a run,
 * return the contact run it belongs to (else null). At a corner the longer
 * contact run wins.
 * Matches Python `_spine_snap_to_frame(tip, runs, w, h, tol)`.
 *
 * @param {[number, number]} tip
 * @param {Array<{ side: 'L'|'R'|'T'|'B', a: number, b: number, center: [number, number] }>} runs
 * @param {number} w
 * @param {number} h
 * @param {number} tol
 * @returns {object|null}
 */
export function spineSnapToFrame(tip, runs, w, h, tol) {
  const [x, y] = tip;
  let best = null;

  for (let i = 0; i < runs.length; i++) {
    const r = runs[i];
    const s = r.side;
    let off, pos;
    if (s === 'L') {
      off = x;
      pos = y;
    } else if (s === 'R') {
      off = (w - 1) - x;
      pos = y;
    } else if (s === 'T') {
      off = y;
      pos = x;
    } else {
      off = (h - 1) - y;
      pos = x;
    }

    if (off <= tol && pos >= r.a - tol && pos <= r.b + tol) {
      if (best === null || (r.b - r.a) > (best.b - best.a)) {
        best = r;
      }
    }
  }

  return best;
}
