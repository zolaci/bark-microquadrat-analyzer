/**
 * js/algorithms/vx_counting.js — W6 v50 V / X Junction Counting
 *
 * Exact port of:
 *   _nearest_on_polyline (lines 398–410)
 *   _spine_junctions     (lines 413–456)
 *   _v_x_items           (lines 459–492)
 *   _count_v_x           (lines 495–498)
 *   _spine_arms_near     (lines 501–526)
 *   _patch_vx_items      (lines 3584–3605)
 * from `microquadrat_analyzer_-_ridge_detection_v50.py`.
 *
 * @module algorithms/vx_counting
 */

import {
  SPINE_JUNCTION_MERGE_CM,
  SPINE_V_EXCLUDES_X,
  SPINE_VX_SHOW_RADIUS_CM,
  SPINE_X_TOLERANCE_CM,
} from '../config/spine_settings.js';

/**
 * Nearest point on polyline `poly` (N x 2, N >= 2) to `pt` ([x, y]).
 * Matches Python `_nearest_on_polyline(pt, poly)`.
 *
 * @param {[number, number]} pt
 * @param {Array<[number, number]>} poly
 * @returns {{ distance: number, point: [number, number], dEnd: number }}
 */
export function nearestOnPolyline(pt, poly) {
  const px = pt[0];
  const py = pt[1];
  let bestD = Infinity;
  let bestX = poly[0][0];
  let bestY = poly[0][1];

  for (let i = 0; i < poly.length - 1; i++) {
    const ax = poly[i][0];
    const ay = poly[i][1];
    const bx = poly[i + 1][0];
    const by = poly[i + 1][1];
    const abx = bx - ax;
    const aby = by - ay;
    const denom = Math.max(abx * abx + aby * aby, 1e-9);
    const rawT = ((px - ax) * abx + (py - ay) * aby) / denom;
    const t = rawT < 0.0 ? 0.0 : (rawT > 1.0 ? 1.0 : rawT);
    const qx = ax + t * abx;
    const qy = ay + t * aby;
    const d = Math.hypot(qx - px, qy - py);
    if (d < bestD) {
      bestD = d;
      bestX = qx;
      bestY = qy;
    }
  }

  const dStart = Math.hypot(bestX - poly[0][0], bestY - poly[0][1]);
  const last = poly[poly.length - 1];
  const dLast = Math.hypot(bestX - last[0], bestY - last[1]);
  const dEnd = Math.min(dStart, dLast);

  return { distance: bestD, point: [bestX, bestY], dEnd };
}

/**
 * Branching points of ONE patch: places where the end of one spine line
 * touches the body of another spine line of the same patch.
 * Matches Python `_spine_junctions(segs, attach_tol, merge_px)`.
 *
 * @param {Array<Array<[number, number]>>} segs
 * @param {number} attachTol
 * @param {number} mergePx
 * @returns {Array<{ x: number, y: number, nBranches: number, ids: Set<number> }>}
 */
export function spineJunctions(segs, attachTol, mergePx) {
  const pts = segs.filter((s) => s && s.length >= 2);
  /** @type {Array<{ i: number, j: number, point: [number, number] }>} */
  const att = [];

  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const ends = [a[0], a[a.length - 1]];
    for (let ei = 0; ei < 2; ei++) {
      const end = ends[ei];
      /** @type {{ d: number, j: number, p: [number, number] }|null} */
      let best = null;
      for (let j = 0; j < pts.length; j++) {
        if (j === i) continue;
        const { distance: d, point: p, dEnd } = nearestOnPolyline(end, pts[j]);
        if (d <= attachTol && dEnd > attachTol) {
          if (best === null || d < best.d) {
            best = { d, j, p };
          }
        }
      }
      if (best !== null) {
        att.push({ i, j: best.j, point: best.p });
      }
    }
  }

  if (att.length === 0) return [];

  const parent = new Int32Array(att.length);
  for (let u = 0; u < att.length; u++) parent[u] = u;

  /**
   * @param {number} u
   * @returns {number}
   */
  const find = (u) => {
    while (parent[u] !== u) {
      parent[u] = parent[parent[u]];
      u = parent[u];
    }
    return u;
  };

  for (let u = 0; u < att.length; u++) {
    for (let v = u + 1; v < att.length; v++) {
      const dist = Math.hypot(att[u].point[0] - att[v].point[0], att[u].point[1] - att[v].point[1]);
      if (dist <= mergePx) {
        parent[find(u)] = find(v);
      }
    }
  }

  /** @type {Map<number, number[]>} */
  const groups = new Map();
  for (let u = 0; u < att.length; u++) {
    const root = find(u);
    let arr = groups.get(root);
    if (!arr) {
      arr = [];
      groups.set(root, arr);
    }
    arr.push(u);
  }

  /** @type {Array<{ x: number, y: number, nBranches: number, ids: Set<number> }>} */
  const nodes = [];
  for (const members of groups.values()) {
    const pairs = new Set();
    const ids = new Set();
    let sx = 0.0;
    let sy = 0.0;
    for (let m = 0; m < members.length; m++) {
      const item = att[members[m]];
      const lo = item.i < item.j ? item.i : item.j;
      const hi = item.i < item.j ? item.j : item.i;
      pairs.add(`${lo},${hi}`);
      ids.add(item.i);
      ids.add(item.j);
      sx += item.point[0];
      sy += item.point[1];
    }
    nodes.push({
      x: sx / members.length,
      y: sy / members.length,
      nBranches: pairs.size,
      ids,
    });
  }

  return nodes;
}

/**
 * From the branching points of one patch, find the V's and X's.
 * Matches Python `_v_x_items(nodes, x_tol_px, v_excludes_x=True)`.
 *
 * @param {Array<{ x: number, y: number, nBranches: number, ids: Set<number> }>} nodes
 * @param {number} xTolPx
 * @param {boolean} [vExcludesX=true]
 * @returns {{ nV: number, nX: number, items: Array<{ kind: 'V'|'X', points: Array<[number, number]>, ids: Set<number> }> }}
 */
export function vxItems(nodes, xTolPx, vExcludesX = true) {
  /** @type {Array<{ x: number, y: number, ids: Set<number> }>} */
  const units = [];
  for (let i = 0; i < nodes.length; i++) {
    const nd = nodes[i];
    const count = Math.trunc(nd.nBranches);
    for (let c = 0; c < count; c++) {
      units.push({ x: nd.x, y: nd.y, ids: nd.ids });
    }
  }

  const total = units.length;
  /** @type {Array<[number, number, number]>} */
  const cand = [];
  for (let k = 0; k < total; k++) {
    for (let l = k + 1; l < total; l++) {
      const d = Math.hypot(units[k].x - units[l].x, units[k].y - units[l].y);
      if (d <= xTolPx) {
        cand.push([d, k, l]);
      }
    }
  }

  cand.sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]) || (a[2] - b[2]));

  const used = new Uint8Array(total);
  /** @type {Array<{ kind: 'V'|'X', points: Array<[number, number]>, ids: Set<number> }>} */
  const items = [];
  let nX = 0;

  for (let c = 0; c < cand.length; c++) {
    const [, k, l] = cand[c];
    if (!used[k] && !used[l]) {
      used[k] = 1;
      used[l] = 1;
      nX++;
      const unionIds = new Set(units[k].ids);
      for (const id of units[l].ids) unionIds.add(id);
      items.push({
        kind: 'X',
        points: [[units[k].x, units[k].y], [units[l].x, units[l].y]],
        ids: unionIds,
      });
    }
  }

  for (let k = 0; k < total; k++) {
    if (!vExcludesX || !used[k]) {
      items.push({
        kind: 'V',
        points: [[units[k].x, units[k].y]],
        ids: new Set(units[k].ids),
      });
    }
  }

  const nV = vExcludesX ? total - 2 * nX : total;
  return { nV, nX, items };
}

/**
 * (V, X) counts of one patch.
 * Matches Python `_count_v_x(nodes, x_tol_px, v_excludes_x=True)`.
 *
 * @param {Array<{ x: number, y: number, nBranches: number, ids: Set<number> }>} nodes
 * @param {number} xTolPx
 * @param {boolean} [vExcludesX=true]
 * @returns {{ nV: number, nX: number }}
 */
export function countVX(nodes, xTolPx, vExcludesX = true) {
  const { nV, nX } = vxItems(nodes, xTolPx, vExcludesX);
  return { nV, nX };
}

/**
 * 1D piecewise-linear interpolation matching `np.interp(x, xp, fp)` for sorted `xp`.
 *
 * @param {number} x
 * @param {Float64Array} xp
 * @param {Array<Array<[number, number]>>|Float64Array} fp
 * @param {number} [coordIdx=0]
 * @returns {number}
 */
function _interpAt(x, xp, seg, coordIdx) {
  const n = xp.length;
  if (x <= xp[0]) return seg[0][coordIdx];
  if (x >= xp[n - 1]) return seg[n - 1][coordIdx];
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xp[mid] <= x) lo = mid;
    else hi = mid;
  }
  const span = xp[hi] - xp[lo];
  const t = span > 0 ? (x - xp[lo]) / span : 0.0;
  return seg[lo][coordIdx] + t * (seg[hi][coordIdx] - seg[lo][coordIdx]);
}

/**
 * Pieces of the spine lines `ids` that lie within `radiusPx` of any of `points`.
 * Matches Python `_spine_arms_near(lines, ids, points, radius_px)`.
 *
 * @param {Array<Array<[number, number]>>} lines
 * @param {Iterable<number>} ids
 * @param {Array<[number, number]>} points
 * @param {number} radiusPx
 * @returns {Array<Array<[number, number]>>}
 */
export function spineArmsNear(lines, ids, points, radiusPx) {
  /** @type {Array<Array<[number, number]>>} */
  const arms = [];
  const sortedIds = Array.from(ids).sort((a, b) => a - b);

  for (let idx = 0; idx < sortedIds.length; idx++) {
    const seg = lines[sortedIds[idx]];
    const n = seg.length;
    if (n < 2) continue;

    const cum = new Float64Array(n);
    cum[0] = 0.0;
    for (let k = 1; k < n; k++) {
      cum[k] = cum[k - 1] + Math.hypot(seg[k][0] - seg[k - 1][0], seg[k][1] - seg[k - 1][1]);
    }
    const total = cum[n - 1];
    if (total <= 0.0) continue;

    const nSamples = Math.max(2, Math.trunc(total / 2.0) + 1);
    const xs = new Float64Array(nSamples);
    const ys = new Float64Array(nSamples);
    const near = new Uint8Array(nSamples);
    const denom = nSamples - 1;

    for (let m = 0; m < nSamples; m++) {
      const sVal = denom > 0 ? (total * m) / denom : 0.0;
      const x = _interpAt(sVal, cum, seg, 0);
      const y = _interpAt(sVal, cum, seg, 1);
      xs[m] = x;
      ys[m] = y;
      let dmin = Infinity;
      for (let p = 0; p < points.length; p++) {
        const d = Math.hypot(x - points[p][0], y - points[p][1]);
        if (d < dmin) dmin = d;
      }
      near[m] = dmin <= radiusPx ? 1 : 0;
    }

    let start = -1;
    for (let k = 0; k <= nSamples; k++) {
      const on = k < nSamples && near[k] === 1;
      if (on && start === -1) {
        start = k;
      } else if (!on && start !== -1) {
        if (k - start >= 2) {
          /** @type {Array<[number, number]>} */
          const piece = [];
          for (let q = start; q < k; q++) {
            piece.push([xs[q], ys[q]]);
          }
          arms.push(piece);
        }
        start = -1;
      }
    }
  }

  return arms;
}

/**
 * (V, X, records) of ONE fissure or ridge patch from its spine lines.
 * Matches Python `_patch_vx_items(self, segs)`.
 *
 * @param {Array<Array<[number, number]>>|null} segs
 * @param {number} pxcm - Pixels per cm (self.current_pxcm in Python)
 * @param {object|null} [settings=null] - Optional override for spine_settings constants
 * @returns {{ nV: number, nX: number, records: Array<{ kind: 'V'|'X', points: Array<[number, number]>, arms: Array<Array<[number, number]>> }> }}
 */
export function patchVxItems(segs, pxcm, settings = null) {
  if (!segs || segs.length < 2) {
    return { nV: 0, nX: 0, records: [] };
  }
  const pxcmVal = pxcm ? Number(pxcm) : 1.0;
  const xTolCm = settings?.SPINE_X_TOLERANCE_CM ?? SPINE_X_TOLERANCE_CM;
  const vExcludesX = settings?.SPINE_V_EXCLUDES_X ?? SPINE_V_EXCLUDES_X;
  const junctionMergeCm = settings?.SPINE_JUNCTION_MERGE_CM ?? SPINE_JUNCTION_MERGE_CM;
  const vxShowRadiusCm = settings?.SPINE_VX_SHOW_RADIUS_CM ?? SPINE_VX_SHOW_RADIUS_CM;

  const attachTol = Math.max(5.0, 0.08 * pxcmVal);
  const mergePx = Math.max(attachTol, junctionMergeCm * pxcmVal);
  const lines = segs.filter((s) => s && s.length >= 2);
  const nodes = spineJunctions(lines, attachTol, mergePx);
  const { nV, nX, items } = vxItems(nodes, xTolCm * pxcmVal, vExcludesX);
  const radius = vxShowRadiusCm * pxcmVal;

  const records = items.map((it) => ({
    kind: it.kind,
    points: it.points.map((pt) => [pt[0], pt[1]]),
    arms: spineArmsNear(lines, it.ids, it.points, radius),
  }));

  return { nV, nX, records };
}
