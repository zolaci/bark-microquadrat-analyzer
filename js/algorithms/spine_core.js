/**
 * js/algorithms/spine_core.js — W1 Shared Tools for v50 Spine Extraction
 *
 * Exact port of:
 *   _spine_dijkstra  (lines 90–223)
 *   _spine_sweep     (lines 226–289)
 *   _spine_trace     (lines 292–299)
 *   _spine_farthest  (lines 302–305)
 *   _spine_dt        (lines 529–539)
 * from `microquadrat_analyzer_-_ridge_detection_v50.py`.
 *
 * @module algorithms/spine_core
 */

const DIAG_STEP = 1.41421356; // Exact Python constant (NOT Math.SQRT2)
const STRAIGHT_STEP = 1.0;

/**
 * Typed-array min-heap ordered by (distance, paddedIndex) so ties break
 * identically to Python's `heapq` on `(d, i)` tuples.
 */
class TypedMinHeap {
  /**
   * @param {number} initialCapacity
   */
  constructor(initialCapacity = 1024) {
    const cap = Math.max(64, initialCapacity | 0);
    this.dist = new Float64Array(cap);
    this.idx = new Int32Array(cap);
    this.size = 0;
  }

  _grow() {
    const newCap = this.dist.length * 2;
    const nd = new Float64Array(newCap);
    const ni = new Int32Array(newCap);
    nd.set(this.dist);
    ni.set(this.idx);
    this.dist = nd;
    this.idx = ni;
  }

  /**
   * @param {number} d
   * @param {number} i
   */
  push(d, i) {
    if (this.size >= this.dist.length) {
      this._grow();
    }
    let pos = this.size++;
    const distArr = this.dist;
    const idxArr = this.idx;
    while (pos > 0) {
      const parent = (pos - 1) >> 1;
      const pd = distArr[parent];
      const pi = idxArr[parent];
      if (d < pd || (d === pd && i < pi)) {
        distArr[pos] = pd;
        idxArr[pos] = pi;
        pos = parent;
      } else {
        break;
      }
    }
    distArr[pos] = d;
    idxArr[pos] = i;
  }

  /**
   * Build heap in-place in O(n) after appending initial items directly.
   */
  heapify() {
    for (let k = (this.size >> 1) - 1; k >= 0; k--) {
      this._siftDown(k);
    }
  }

  /**
   * @param {number} pos
   */
  _siftDown(pos) {
    const n = this.size;
    const distArr = this.dist;
    const idxArr = this.idx;
    const d = distArr[pos];
    const i = idxArr[pos];

    while (true) {
      const left = (pos << 1) + 1;
      if (left >= n) break;
      let best = left;
      const right = left + 1;
      if (right < n) {
        const rd = distArr[right];
        const ld = distArr[left];
        if (rd < ld || (rd === ld && idxArr[right] < idxArr[left])) {
          best = right;
        }
      }
      const bd = distArr[best];
      const bi = idxArr[best];
      if (bd < d || (bd === d && bi < i)) {
        distArr[pos] = bd;
        idxArr[pos] = bi;
        pos = best;
      } else {
        break;
      }
    }
    distArr[pos] = d;
    idxArr[pos] = i;
  }
}

/**
 * Shortest-path search inside the patch (8 directions).
 * Matches Python `_spine_dijkstra(mask, cost, sources, target=None, need_parent=True)`.
 *
 * @param {Uint8Array} mask - Row-major w*h mask (>0 is allowed)
 * @param {number} w
 * @param {number} h
 * @param {Float64Array|Float32Array} cost - Row-major w*h per-pixel cost
 * @param {Array<[number, number]>} sources - Array of [x, y] source points
 * @param {[number, number]|null} [target=null] - Optional [x, y] target for early stop
 * @param {boolean} [needParent=true]
 * @returns {{ dist: Float64Array, parent: Int32Array|null }}
 */
export function spineDijkstra(mask, w, h, cost, sources, target = null, needParent = true) {
  const W2 = w + 2;
  const nPad = (h + 2) * W2;

  const allowed = new Uint8Array(nPad);
  const costPad = new Float64Array(nPad);
  for (let y = 0; y < h; y++) {
    const srcOff = y * w;
    const dstOff = (y + 1) * W2 + 1;
    for (let x = 0; x < w; x++) {
      if (mask[srcOff + x] > 0) {
        allowed[dstOff + x] = 1;
      }
      costPad[dstOff + x] = cost[srcOff + x];
    }
  }

  const dist = new Float64Array(nPad);
  dist.fill(Infinity);
  const parent = needParent ? new Int32Array(nPad) : null;
  if (parent) parent.fill(-1);

  const heap = new TypedMinHeap(Math.max(1024, sources.length * 4));
  for (let k = 0; k < sources.length; k++) {
    const sx = Math.trunc(sources[k][0]);
    const sy = Math.trunc(sources[k][1]);
    const i = (sy + 1) * W2 + sx + 1;
    dist[i] = 0.0;
    heap.dist[heap.size] = 0.0;
    heap.idx[heap.size] = i;
    heap.size++;
  }
  heap.heapify();

  const tIdx = target === null
    ? -1
    : (Math.trunc(target[1]) + 1) * W2 + Math.trunc(target[0]) + 1;

  const o1 = -W2 - 1;
  const o2 = -W2;
  const o3 = -W2 + 1;
  const o4 = -1;
  const o5 = 1;
  const o6 = W2 - 1;
  const o7 = W2;
  const o8 = W2 + 1;

  const sD = DIAG_STEP * 0.5;
  const sS = STRAIGHT_STEP * 0.5;

  if (needParent) {
    while (heap.size > 0) {
      const d = heap.dist[0];
      const i = heap.idx[0];
      heap.size--;
      if (heap.size > 0) {
        heap.dist[0] = heap.dist[heap.size];
        heap.idx[0] = heap.idx[heap.size];
        heap._siftDown(0);
      }

      if (d > dist[i]) continue;
      if (i === tIdx) break;

      const ci = costPad[i];
      let j, nd;

      j = i + o1;
      if (allowed[j]) { nd = d + sD * (ci + costPad[j]); if (nd < dist[j]) { dist[j] = nd; parent[j] = i; heap.push(nd, j); } }
      j = i + o2;
      if (allowed[j]) { nd = d + sS * (ci + costPad[j]); if (nd < dist[j]) { dist[j] = nd; parent[j] = i; heap.push(nd, j); } }
      j = i + o3;
      if (allowed[j]) { nd = d + sD * (ci + costPad[j]); if (nd < dist[j]) { dist[j] = nd; parent[j] = i; heap.push(nd, j); } }
      j = i + o4;
      if (allowed[j]) { nd = d + sS * (ci + costPad[j]); if (nd < dist[j]) { dist[j] = nd; parent[j] = i; heap.push(nd, j); } }
      j = i + o5;
      if (allowed[j]) { nd = d + sS * (ci + costPad[j]); if (nd < dist[j]) { dist[j] = nd; parent[j] = i; heap.push(nd, j); } }
      j = i + o6;
      if (allowed[j]) { nd = d + sD * (ci + costPad[j]); if (nd < dist[j]) { dist[j] = nd; parent[j] = i; heap.push(nd, j); } }
      j = i + o7;
      if (allowed[j]) { nd = d + sS * (ci + costPad[j]); if (nd < dist[j]) { dist[j] = nd; parent[j] = i; heap.push(nd, j); } }
      j = i + o8;
      if (allowed[j]) { nd = d + sD * (ci + costPad[j]); if (nd < dist[j]) { dist[j] = nd; parent[j] = i; heap.push(nd, j); } }
    }
  } else {
    while (heap.size > 0) {
      const d = heap.dist[0];
      const i = heap.idx[0];
      heap.size--;
      if (heap.size > 0) {
        heap.dist[0] = heap.dist[heap.size];
        heap.idx[0] = heap.idx[heap.size];
        heap._siftDown(0);
      }

      if (d > dist[i]) continue;
      if (i === tIdx) break;

      const ci = costPad[i];
      let j, nd;

      j = i + o1;
      if (allowed[j]) { nd = d + sD * (ci + costPad[j]); if (nd < dist[j]) { dist[j] = nd; heap.push(nd, j); } }
      j = i + o2;
      if (allowed[j]) { nd = d + sS * (ci + costPad[j]); if (nd < dist[j]) { dist[j] = nd; heap.push(nd, j); } }
      j = i + o3;
      if (allowed[j]) { nd = d + sD * (ci + costPad[j]); if (nd < dist[j]) { dist[j] = nd; heap.push(nd, j); } }
      j = i + o4;
      if (allowed[j]) { nd = d + sS * (ci + costPad[j]); if (nd < dist[j]) { dist[j] = nd; heap.push(nd, j); } }
      j = i + o5;
      if (allowed[j]) { nd = d + sS * (ci + costPad[j]); if (nd < dist[j]) { dist[j] = nd; heap.push(nd, j); } }
      j = i + o6;
      if (allowed[j]) { nd = d + sD * (ci + costPad[j]); if (nd < dist[j]) { dist[j] = nd; heap.push(nd, j); } }
      j = i + o7;
      if (allowed[j]) { nd = d + sS * (ci + costPad[j]); if (nd < dist[j]) { dist[j] = nd; heap.push(nd, j); } }
      j = i + o8;
      if (allowed[j]) { nd = d + sD * (ci + costPad[j]); if (nd < dist[j]) { dist[j] = nd; heap.push(nd, j); } }
    }
  }

  const distOut = new Float64Array(w * h);
  for (let y = 0; y < h; y++) {
    const srcOff = (y + 1) * W2 + 1;
    const dstOff = y * w;
    for (let x = 0; x < w; x++) {
      distOut[dstOff + x] = dist[srcOff + x];
    }
  }

  if (!needParent) {
    return { dist: distOut, parent: null };
  }

  const parOut = new Int32Array(w * h);
  parOut.fill(-1);
  for (let y = 0; y < h; y++) {
    const srcOff = (y + 1) * W2 + 1;
    const dstOff = y * w;
    for (let x = 0; x < w; x++) {
      const pv = parent[srcOff + x];
      if (pv >= 0) {
        parOut[dstOff + x] = (((pv / W2) | 0) - 1) * w + ((pv % W2) - 1);
      }
    }
  }

  return { dist: distOut, parent: parOut };
}

/**
 * Uniform-cost sweep from `sources` to every patch pixel.
 * Matches Python `_spine_sweep(mask, sources)`.
 *
 * @param {Uint8Array} mask - Row-major w*h mask (>0 is allowed)
 * @param {number} w
 * @param {number} h
 * @param {Array<[number, number]>} sources - Array of [x, y] source points
 * @returns {Float64Array} Row-major w*h distances
 */
export function spineSweep(mask, w, h, sources) {
  const W2 = w + 2;
  const nPad = (h + 2) * W2;

  const allowed = new Uint8Array(nPad);
  for (let y = 0; y < h; y++) {
    const srcOff = y * w;
    const dstOff = (y + 1) * W2 + 1;
    for (let x = 0; x < w; x++) {
      if (mask[srcOff + x] > 0) {
        allowed[dstOff + x] = 1;
      }
    }
  }

  const dist = new Float64Array(nPad);
  dist.fill(Infinity);

  const heap = new TypedMinHeap(Math.max(1024, sources.length * 4));
  for (let k = 0; k < sources.length; k++) {
    const sx = Math.trunc(sources[k][0]);
    const sy = Math.trunc(sources[k][1]);
    const i = (sy + 1) * W2 + sx + 1;
    dist[i] = 0.0;
    heap.dist[heap.size] = 0.0;
    heap.idx[heap.size] = i;
    heap.size++;
  }
  heap.heapify();

  const o1 = -W2 - 1;
  const o2 = -W2;
  const o3 = -W2 + 1;
  const o4 = -1;
  const o5 = 1;
  const o6 = W2 - 1;
  const o7 = W2;
  const o8 = W2 + 1;

  const sd = DIAG_STEP;
  const ss = STRAIGHT_STEP;

  while (heap.size > 0) {
    const d = heap.dist[0];
    const i = heap.idx[0];
    heap.size--;
    if (heap.size > 0) {
      heap.dist[0] = heap.dist[heap.size];
      heap.idx[0] = heap.idx[heap.size];
      heap._siftDown(0);
    }

    if (d > dist[i]) continue;

    let j, nd;
    j = i + o1; if (allowed[j]) { nd = d + sd; if (nd < dist[j]) { dist[j] = nd; heap.push(nd, j); } }
    j = i + o2; if (allowed[j]) { nd = d + ss; if (nd < dist[j]) { dist[j] = nd; heap.push(nd, j); } }
    j = i + o3; if (allowed[j]) { nd = d + sd; if (nd < dist[j]) { dist[j] = nd; heap.push(nd, j); } }
    j = i + o4; if (allowed[j]) { nd = d + ss; if (nd < dist[j]) { dist[j] = nd; heap.push(nd, j); } }
    j = i + o5; if (allowed[j]) { nd = d + ss; if (nd < dist[j]) { dist[j] = nd; heap.push(nd, j); } }
    j = i + o6; if (allowed[j]) { nd = d + sd; if (nd < dist[j]) { dist[j] = nd; heap.push(nd, j); } }
    j = i + o7; if (allowed[j]) { nd = d + ss; if (nd < dist[j]) { dist[j] = nd; heap.push(nd, j); } }
    j = i + o8; if (allowed[j]) { nd = d + sd; if (nd < dist[j]) { dist[j] = nd; heap.push(nd, j); } }
  }

  const distOut = new Float64Array(w * h);
  for (let y = 0; y < h; y++) {
    const srcOff = (y + 1) * W2 + 1;
    const dstOff = y * w;
    for (let x = 0; x < w; x++) {
      distOut[dstOff + x] = dist[srcOff + x];
    }
  }

  return distOut;
}

/**
 * Walk back from `endXy` to source using `parent`.
 * Matches Python `_spine_trace(parent, w, end_xy)`.
 *
 * @param {Int32Array} parent
 * @param {number} w
 * @param {[number, number]} endXy
 * @returns {Array<[number, number]>} Points from source to end
 */
export function spineTrace(parent, w, endXy) {
  /** @type {Array<[number, number]>} */
  const path = [];
  let i = Math.trunc(endXy[1]) * w + Math.trunc(endXy[0]);
  while (i !== -1) {
    path.push([i % w, (i / w) | 0]);
    i = parent[i];
  }
  path.reverse();
  return path;
}

/**
 * Find the farthest finite pixel (breaking ties by lowest index).
 * Matches Python `_spine_farthest(dist, w)`.
 *
 * @param {Float64Array} dist
 * @param {number} w
 * @returns {{ point: [number, number], dist: number }}
 */
export function spineFarthest(dist, w) {
  let maxVal = -Infinity;
  let bestIdx = 0;
  for (let i = 0; i < dist.length; i++) {
    const v = Number.isFinite(dist[i]) ? dist[i] : -1.0;
    if (v > maxVal) {
      maxVal = v;
      bestIdx = i;
    }
  }
  return {
    point: [bestIdx % w, (bestIdx / w) | 0],
    dist: maxVal,
  };
}

/**
 * Distance of every patch pixel to the nearest patch edge, extending open frame
 * sides outward by edge-replication (up to 256 px) so the frame does not count
 * as an edge. Uses OpenCV.js `distanceTransform(DIST_L2, 5)`.
 *
 * Matches Python `_spine_dt(mask, flags)`.
 *
 * @param {any} cv - Initialized OpenCV.js instance
 * @param {Uint8Array} mask - Row-major w*h mask (0/1 or 0/255)
 * @param {number} w
 * @param {number} h
 * @param {[boolean, boolean, boolean, boolean]} flags - [left, top, right, bottom]
 * @returns {Float64Array} Row-major w*h distances
 */
export function spineDt(cv, mask, w, h, flags) {
  const P = Math.min(Math.max(h, w), 256);
  const padL = flags[0] ? P : 0;
  const padT = flags[1] ? P : 0;
  const padR = flags[2] ? P : 0;
  const padB = flags[3] ? P : 0;

  const extW = w + padL + padR;
  const extH = h + padT + padB;
  const fullW = extW + 2;
  const fullH = extH + 2;

  const paddedMat = cv.Mat.zeros(fullH, fullW, cv.CV_8UC1);
  const dtMat = new cv.Mat();

  try {
    const pData = paddedMat.data;
    // Fill interior [1..extH] x [1..extW] with edge-replicated mask
    for (let ey = 0; ey < extH; ey++) {
      let sy = ey - padT;
      if (sy < 0) sy = 0;
      else if (sy >= h) sy = h - 1;
      const srcRow = sy * w;
      const dstRow = (ey + 1) * fullW + 1;

      for (let ex = 0; ex < extW; ex++) {
        let sx = ex - padL;
        if (sx < 0) sx = 0;
        else if (sx >= w) sx = w - 1;
        pData[dstRow + ex] = mask[srcRow + sx];
      }
    }

    cv.distanceTransform(paddedMat, dtMat, cv.DIST_L2, 5);
    const dtData = dtMat.data32F;

    const out = new Float64Array(w * h);
    const offY = 1 + padT;
    const offX = 1 + padL;
    for (let y = 0; y < h; y++) {
      const srcRow = (offY + y) * fullW + offX;
      const dstRow = y * w;
      for (let x = 0; x < w; x++) {
        out[dstRow + x] = dtData[srcRow + x];
      }
    }
    return out;
  } finally {
    paddedMat.delete();
    dtMat.delete();
  }
}
