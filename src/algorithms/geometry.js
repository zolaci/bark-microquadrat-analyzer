/**
 * algorithms/geometry.js — Polyline projection and arc-length subsegment extraction
 *
 * Authoritative Python v37 reference:
 *   `_project_point_on_polyline` (lines 575–599)
 *   `_extract_subsegment` (lines 602–662)
 *   (`microquadrat_analyzer - ridge detection_v37.py`)
 *
 * @module algorithms/geometry
 */

import { clamp } from './cvUtils.js';

/**
 * Project `mousePt` onto `polyPts`.
 * Returns `{ projPt, dist, normal }` where `normal` is the unit normal perpendicular
 * to the closest segment.
 *
 * @param {Array<[number, number]>} polyPts
 * @param {[number, number]} mousePt
 * @returns {{ projPt: [number, number]|null, dist: number, normal: [number, number] }}
 */
export function projectPointOnPolyline(polyPts, mousePt) {
  let bestDist = Infinity;
  /** @type {[number, number]|null} */
  let bestProj = null;
  /** @type {[number, number]} */
  let bestNormal = [0.0, 1.0];

  if (!polyPts || polyPts.length < 2) {
    return { projPt: bestProj, dist: bestDist, normal: bestNormal };
  }

  const mx = mousePt[0];
  const my = mousePt[1];

  for (let i = 0; i < polyPts.length - 1; i++) {
    const p1 = polyPts[i];
    const p2 = polyPts[i + 1];
    const vx = p2[0] - p1[0];
    const vy = p2[1] - p1[1];
    const vLenSq = vx * vx + vy * vy;
    if (vLenSq < 1e-12) continue;

    const u = clamp(((mx - p1[0]) * vx + (my - p1[1]) * vy) / vLenSq, 0.0, 1.0);
    const projX = p1[0] + u * vx;
    const projY = p1[1] + u * vy;
    const d = Math.hypot(mx - projX, my - projY);
    if (d < bestDist) {
      bestDist = d;
      bestProj = [projX, projY];
      const L = Math.hypot(vx, vy);
      bestNormal = [-vy / L, vx / L];
    }
  }

  return { projPt: bestProj, dist: bestDist, normal: bestNormal };
}

// Project from the current pointer and transform, even if the image moved
// under a stationary cursor. A display preview is never a measurement.
export function graduationProjection(line, point, scale) {
  const projection = projectPointOnPolyline(line?.polyline, point);
  return projection.projPt && projection.dist * scale < 35 ? projection : null;
}

/**
 * Extract a subsegment of `segPts` centered at the projection of `clickPt`,
 * extending at most `halfLenPx` along the polyline in both directions (max `2 * halfLenPx`).
 *
 * @param {Array<[number, number]>} segPts
 * @param {[number, number]} clickPt
 * @param {number} halfLenPx
 * @returns {{ subPts: Array<[number, number]>, actualLenPx: number }}
 */
export function extractSubsegment(segPts, clickPt, halfLenPx) {
  if (!segPts || segPts.length < 2) {
    return {
      subPts: (segPts || []).map((p) => [p[0], p[1]]),
      actualLenPx: 0.0,
    };
  }

  const n = segPts.length;
  const segLens = new Float64Array(n - 1);
  const cumLens = new Float64Array(n);
  cumLens[0] = 0.0;

  for (let i = 0; i < n - 1; i++) {
    const len = Math.hypot(segPts[i + 1][0] - segPts[i][0], segPts[i + 1][1] - segPts[i][1]);
    segLens[i] = len;
    cumLens[i + 1] = cumLens[i] + len;
  }

  const totalLen = cumLens[n - 1];
  if (totalLen <= 1e-6) {
    return {
      subPts: segPts.map((p) => [p[0], p[1]]),
      actualLenPx: 0.0,
    };
  }

  // Find closest point on polyline to clickPt
  let bestDist = Infinity;
  let bestS = 0.0;
  const cx = clickPt[0];
  const cy = clickPt[1];

  for (let i = 0; i < n - 1; i++) {
    const p1 = segPts[i];
    const p2 = segPts[i + 1];
    const vx = p2[0] - p1[0];
    const vy = p2[1] - p1[1];
    const vLenSq = vx * vx + vy * vy;
    if (vLenSq < 1e-12) continue;

    const u = clamp(((cx - p1[0]) * vx + (cy - p1[1]) * vy) / vLenSq, 0.0, 1.0);
    const projX = p1[0] + u * vx;
    const projY = p1[1] + u * vy;
    const dist = Math.hypot(cx - projX, cy - projY);
    if (dist < bestDist) {
      bestDist = dist;
      bestS = cumLens[i] + u * segLens[i];
    }
  }

  const sMin = Math.max(0.0, bestS - halfLenPx);
  const sMax = Math.min(totalLen, bestS + halfLenPx);

  /**
   * @param {number} sVal
   * @returns {[number, number]}
   */
  const ptAtS = (sVal) => {
    // Equivalent to np.searchsorted(cum_lens, s_val) (side='left')
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (cumLens[mid] < sVal) lo = mid + 1;
      else hi = mid;
    }
    const idx = lo;

    if (idx === 0) return [segPts[0][0], segPts[0][1]];
    if (idx >= n) return [segPts[n - 1][0], segPts[n - 1][1]];

    const s0 = cumLens[idx - 1];
    const s1 = cumLens[idx];
    if (s1 - s0 < 1e-8) return [segPts[idx][0], segPts[idx][1]];

    const t = (sVal - s0) / (s1 - s0);
    return [
      segPts[idx - 1][0] + t * (segPts[idx][0] - segPts[idx - 1][0]),
      segPts[idx - 1][1] + t * (segPts[idx][1] - segPts[idx - 1][1]),
    ];
  };

  const startPt = ptAtS(sMin);
  const endPt = ptAtS(sMax);

  /** @type {Array<[number, number]>} */
  const sub = [startPt];
  for (let i = 0; i < n; i++) {
    if (cumLens[i] > sMin + 1e-4 && cumLens[i] < sMax - 1e-4) {
      sub.push([segPts[i][0], segPts[i][1]]);
    }
  }
  sub.push(endPt);

  return {
    subPts: sub,
    actualLenPx: sMax - sMin,
  };
}
