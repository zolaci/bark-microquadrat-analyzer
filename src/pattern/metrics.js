import { marginPixels, inSamplingMask, maskedFootprints, samplingPixels, validSamplingMask } from './area.js';
import { checkDimensions, checkScale } from '../algorithms/limits.js';
import { kinds, shapes, MAX_OBJECTS } from './model.js';
import { boxGeometry, measureObject } from './geometry.js';
export { measureObject };

const rad = Math.PI / 180;
const mean = a => a.length ? a.reduce((sum, n) => sum + n, 0) / a.length : null;
const percent = (n, total) => total ? 100 * n / total : null;
// Type 7 quantiles (linear interpolation at position (n-1)p).
function iqr(values) {
  if (!values.length) return null;
  const sorted = values.sort((a, b) => a - b);
  const at = p => {
    const index = p * (sorted.length - 1), lo = Math.floor(index);
    return sorted[lo] + (index-lo) * (sorted[Math.ceil(index)] - sorted[lo]);
  };
  return at(0.75) - at(0.25);
}

function median(values) {
  if (!values.length) return null;
  const a = [...values].sort((a, b) => a - b), m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

export function touchesEdge(points, width, height) {
  return points.length > 1 && points.some(([u, v]) => u <= 0 || v <= 0 || u >= width || v >= height);
}

export function reportedShape(object, measurement, edge) {
  return edge || object.points.length === 1 ? 'unknown' : object.shapeOverride ?? measurement.shape;
}

function sample(objects, width, height, pxPerCm, axisDeg, marginMm, centersOnly = false, areaMask = null, measure = measureObject) {
  checkDimensions(width, height, true);
  checkScale(width, pxPerCm);
  const px = pxPerCm / 10;
  const x0 = marginPixels(marginMm, pxPerCm), x1 = width - x0, y0 = x0, y1 = height - y0;
  if (!Array.isArray(objects) || objects.length > MAX_OBJECTS || !Number.isFinite(axisDeg) ||
      !Number.isFinite(marginMm) || marginMm < 0 || x0 >= x1 || y0 >= y1) throw Error('Invalid sampling window.');
  if (areaMask && !validSamplingMask(areaMask, width, height, x0)) throw Error('Invalid sampling mask.');
  const members = [], outlines = [];
  for (const o of objects) {
    if (o.status === 'rejected') continue;
    const points = o.points;
    let m;
    if (centersOnly && points.length > 1) {
      const { x, y } = boxGeometry(points);
      m = { center: [x, y] };
    } else {
      m = measure(points, pxPerCm, axisDeg);
    }
    const [x, y] = m.center;
    if (areaMask && !inSamplingMask(areaMask, x, y)) continue;
    if (!centersOnly && points.length > 1) outlines.push({ points, area: m.areaMm2 * px * px });
    if (x < x0 || y < y0 || x >= x1 || y >= y1) continue;
    // The counting inset is distinct from the physical photograph boundary.
    // An outline can cross the inset and still be completely visible.
    const edge = touchesEdge(points, width, height);
    const shape = reportedShape(o, m, edge);
    members.push({ ...m, points, edge, shape, kind: o.kind ?? 'unknown', id: o.id });
  }
  const area = areaMask ? samplingPixels(areaMask, x0) : (x1 - x0) * (y1 - y0);
  const footprints = areaMask && outlines.length ? maskedFootprints(areaMask, x0, outlines) : null;
  if (footprints) {
    for (const m of members) {
      if (!footprints.clipped.has(m.points)) continue;
      m.edge = true;
      m.shape = 'unknown';
    }
  }
  return { members, outlines, x0, x1, y0, y1, px, axisDeg, area, footprints };
}

// Exact polygon union in a rectangular window. Horizontal slices have linear
// boundaries between vertex heights and edge crossings. One midpoint suffices
// for each such slab. Orient every polygon consistently so nested or duplicate
// outlines have nonzero winding and are counted once. Window edges act as
// stationary crossings for clipping. Cap pathological overlapping imports.
function coverage({ members, outlines, x0, x1, y0, y1, footprints, area: samplingArea }) {
  if (footprints) return footprints.covered == null ? null : percent(footprints.covered, samplingArea);
  if (!outlines.length) return members.length ? null : 0;
  // Most real footprints are small and separated. Integrate their area
  // directly if their bounding box cannot touch another outline or an edge.
  for (const box of outlines) {
    box.left = box.top = Infinity;
    box.right = box.bottom = -Infinity;
    for (const [x, y] of box.points) {
      box.left = Math.min(box.left, x); box.right = Math.max(box.right, x);
      box.top = Math.min(box.top, y); box.bottom = Math.max(box.bottom, y);
    }
    box.sweep = box.left < x0 || box.top < y0 || box.right > x1 || box.bottom > y1;
  }
  outlines.sort((a, b) => a.left - b.left);
  const events = [];
  let area = 0;
  for (let i = 0; i < outlines.length; i++) {
    const box = outlines[i];
    for (let j = i + 1; j < outlines.length && outlines[j].left < box.right; j++) {
      if (outlines[j].top < box.bottom && outlines[j].bottom > box.top) {
        box.sweep = outlines[j].sweep = true;
      }
    }
    if (!box.sweep) {
      area += box.area;
      continue;
    }
    const poly = box.points;
    let sign = 0, prev = poly.at(-1);
    for (const p of poly) {
      sign += prev[0] * p[1] - prev[1] * p[0];
      prev = p;
    }
    for (const p of poly) {
      const [x, y] = prev, [u, v] = p;
      prev = p;
      const start = Math.max(y0, Math.min(y, v)), end = Math.min(y1, Math.max(y, v));
      if (end > start) events.push({ x, y, start, end, slope: (u - x) / (v - y), wind: Math.sign(sign * (v - y)) });
    }
  }
  events.sort((a, b) => a.start - b.start);
  const active = [x0, x1].map(x => ({ x, y: y0, end: y1, wind: 0, slope: 0 }));
  let index = 0, work = 0;
  for (let y = y0; y < y1;) {
    while (index < events.length && events[index].start <= y) active.push(events[index++]);
    let end = events[index]?.start ?? y1;
    let size = 0;
    for (const e of active) {
      if (e.end <= y) continue;
      e.pos = e.x + e.slope * (y - e.y);
      active[size++] = e;
      end = Math.min(end, e.end);
    }
    active.length = size;
    work += size;
    if (work > 12_000_000) return null;
    // Resolve ties immediately above the current height.
    const eps = Math.min(1e-8, (end - y) / 2);
    active.sort((a, b) => a.pos - b.pos + (a.slope - b.slope) * eps);
    for (let i = 1; i < size; i++) {
      const a = active[i - 1], b = active[i];
      if (a.slope <= b.slope) continue;
      const meet = y + (b.pos - a.pos) / (a.slope - b.slope);
      if (meet > y && meet < end) end = meet;
    }
    let wind = 0, last = x0;
    for (const e of active) {
      const x = Math.max(x0, Math.min(x1, e.pos + e.slope * (end - y) / 2));
      if (wind) area += (x - last) * (end - y);
      last = x;
      wind += e.wind;
    }
    y = end;
  }
  return Math.max(0, Math.min(100, percent(area, (x1 - x0) * (y1 - y0))));
}

// Nearest-neighbour distance uses all counted centres, with the Donnelly
// rectangular-boundary correction applied to the expected mean under CSR.
function spacing(members, width, height, px, rectangular) {
  const n = members.length;
  if (n < 2) return { nearestNeighborMm: null, aggregationRatio: null };
  const nn2 = new Array(n).fill(Infinity);
  for (let i = 0; i < n; i++) {
    const [x, y] = members[i].center;
    for (let j = 0; j < i; j++) {
      const c = members[j].center;
      const d = (x - c[0]) ** 2 + (y - c[1]) ** 2;
      if (d < nn2[i]) nn2[i] = d;
      if (d < nn2[j]) nn2[j] = d;
    }
  }
  const nn = nn2.map(Math.sqrt);
  // The rectangular Donnelly correction does not describe a perforated mask.
  const expected = Math.sqrt(width * height / n) / 2 + (0.0514 + 0.041 / Math.sqrt(n)) * 2 * (width + height) / n;
  return { nearestNeighborMm: median(nn) / px, aggregationRatio: rectangular ? mean(nn) / expected : null };
}

function directions(complete) {
  const oriented = complete.filter(m => m.angleDeg != null);
  const n = oriented.length;
  const h = mean(oriented.map(m => Math.cos(2 * m.angleDeg * rad)));
  const v = mean(oriented.map(m => Math.sin(2 * m.angleDeg * rad)));
  const r = n ? Math.min(1, Math.hypot(h, v)) : null;
  const ratio = dir => percent(oriented.filter(m => m.direction === dir).length, n);
  return {
    orientedCount: n, transversePct: ratio('transverse'), axialPct: ratio('axial'), obliquePct: ratio('oblique'),
    directionBalance: h, orientationStrength: r,
    dispersionDeg: r > 1e-12 ? Math.sqrt(-2 * Math.log(r)) / (2 * rad) : null,
  };
}

// A common transverse direction for every band makes spacing meaningful.
// Project coordinates relative to the window centre onto the transverse (u)
// and axial (v) directions. Clip each centreline to the actual rectangle.
function bandsAt({ members, x0, x1, y0, y1, px, axisDeg }, offset) {
  const angle = (axisDeg + offset) * rad, c = Math.cos(angle), s = Math.sin(angle);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const u = ([x, y]) => (x - cx) * c + (y - cy) * s;
  const v = ([x, y]) => (y - cy) * c - (x - cx) * s;
  const axial = Math.abs(s) * (x1 - x0) + Math.abs(c) * (y1 - y0);
  const strip = Math.min(3 * px, axial * 0.1);
  const expected = members.length * strip / axial;
  const minimum = Math.max(3, Math.ceil(expected + 2 * Math.sqrt(expected)));
  const sorted = members.map(m => ({ m, u: u(m.center), v: v(m.center) })).sort((a, b) => a.v - b.v);
  const candidates = [];
  for (let i = 0; i <= sorted.length - minimum; i++) {
    let end = i, lo = Infinity, hi = -Infinity;
    while (end < sorted.length && sorted[end].v - sorted[i].v <= strip) {
      lo = Math.min(lo, sorted[end].u);
      hi = Math.max(hi, sorted[end].u);
      end++;
    }
    if (end - i < minimum) continue;
    const spread = sorted[end - 1].v - sorted[i].v;
    const t = sorted[i].v + spread / 2;
    const x = cx - t * s, y = cy + t * c;
    let left = -Infinity, right = Infinity;
    for (const [a, b, d] of [[x0 - x, x1 - x, c], [y0 - y, y1 - y, s]]) {
      if (Math.abs(d) < 1e-12) continue;
      left = Math.max(left, Math.min(a / d, b / d));
      right = Math.min(right, Math.max(a / d, b / d));
    }
    if (hi - lo < 0.3 * (right - left) || right - left <= 0) continue;
    candidates.push({ i, end, count: end - i, spread, t, x, y, left, right });
  }
  candidates.sort((a, b) => b.count - a.count || a.spread - b.spread);
  const bands = [];
  const assigned = new Set();
  for (const { i, end, spread, t, x, y, left, right } of candidates) {
    if (bands.some(b => Math.abs(b.t - t) < strip)) continue;
    const group = sorted.slice(i, end);
    if (group.some(p => assigned.has(p))) continue;
    // Repeated clicks at the same centre cannot by themselves create a row.
    group.sort((a, b) => a.u - b.u || a.v - b.v);
    const distinct = group.reduce((n, p, k) =>
      n + (k === 0 || p.u !== group[k - 1].u || p.v !== group[k - 1].v ? 1 : 0), 0);
    if (distinct < minimum) continue;
    for (const p of group) assigned.add(p);
    const spans = [];
    for (const { m } of group) {
      if (m.points.length === 1) continue;
      const us = m.points.map(u);
      spans.push([Math.min(...us), Math.max(...us)]);
    }
    let covered = 0, last = left;
    for (const [a, b] of spans.sort((p, q) => p[0] - q[0])) {
      const stop = Math.min(b, right);
      covered += Math.max(0, stop - Math.max(a, last));
      last = Math.max(last, stop);
    }
    const position = z => [Math.max(x0, Math.min(x1, x + c * z)), Math.max(y0, Math.min(y1, y + s * z))];
    bands.push({ start: position(left), end: position(right), ids: group.map(p => p.m.id), t, spread,
      continuity: spans.length === group.length ? percent(covered, right - left) : null });
  }
  return bands.sort((a, b) => a.t - b.t);
}

function bandsIn(window) {
  if (window.members.length < 3) return [];
  let best = [], n = 0, spread = Infinity;
  for (const offset of [0, -4, 4]) {
    const bands = bandsAt(window, offset);
    const count = bands.reduce((sum, b) => sum + b.ids.length, 0);
    const scatter = bands.reduce((sum, b) => sum + b.spread, 0);
    if (count > n || (count === n && scatter < spread)) {
      best = bands; n = count; spread = scatter;
    }
  }
  return best;
}

export function findBands(objects, width, height, pxPerCm, axisDeg = 0, marginMm = 0) {
  return bandsIn(sample(objects, width, height, pxPerCm, axisDeg, marginMm, true))
    .map(({ start, end, ids }) => ({ start, end, ids }));
}

export function analyzePatterns(objects, width, height, pxPerCm, axisDeg = 0, marginMm = 0, areaMask = null, measure = measureObject) {
  const window = sample(objects, width, height, pxPerCm, axisDeg, marginMm, false, areaMask, measure);
  const { members, x0, x1, y0, y1, px } = window;
  const count = members.length;
  const areaCm2 = window.area / (pxPerCm * pxPerCm);
  const complete = members.filter(m => !m.edge && m.points.length > 1);
  const values = key => complete.map(m => m[key]);
  // Row support and continuity use the full transverse span of a rectangle.
  const bands = areaMask ? [] : bandsIn(window);
  const known = members.filter(m => m.shape !== 'unknown').length;
  const stats = { areaCm2, count, densityPer100Cm2: 100 * count / areaCm2,
    densityPerM2: 10000 * count / areaCm2 };
  for (const kind of kinds) {
    const n = members.filter(m => m.kind === kind).length;
    stats[kind + 'Count'] = n;
    stats[kind + 'DensityPer100Cm2'] = 100 * n / areaCm2;
    stats[kind + 'DensityPerM2'] = 10000 * n / areaCm2;
  }
  let entropy = 0;
  for (const shape of shapes) {
    const n = members.filter(m => m.shape === shape).length;
    stats[shape === 'unknown' ? 'unknownShapeCount' : shape + 'Count'] = n;
    if (shape !== 'unknown' && n) entropy -= n / known * Math.log(n / known);
  }
  // Stripes often run out of frame. Report the visible mean width
  // (area / long span) and axial circular mean separately from complete
  // object metrics, which must continue to exclude clipped shapes.
  const stripes = members.filter(m => m.kind === 'stripe' && m.lengthMm && m.angleDeg != null);
  const c = mean(stripes.map(m => Math.cos(2*m.angleDeg*rad)));
  const s = mean(stripes.map(m => Math.sin(2*m.angleDeg*rad)));
  const summary = {
    stripeWidthMm: mean(stripes.map(m => m.areaMm2 / m.lengthMm)),
    stripeDirectionDeg: Math.hypot(s,c)>1e-8 ? (Math.atan2(s,c)/(2*rad)+180)%180 : null,
    ...stats, outlinedCount: complete.length, edgeCount: members.filter(m => m.edge).length,
    coveragePct: coverage(window), centerOnlyCount: members.filter(m => m.points.length === 1).length,
    unknownShapePct: percent(count - known, count),
    iqrLengthMm: iqr(values('lengthMm')), iqrWidthMm: iqr(values('widthMm')), iqrAreaMm2: iqr(values('areaMm2')),
    meanLengthMm: mean(values('lengthMm')), medianLengthMm: median(values('lengthMm')),
    meanWidthMm: mean(values('widthMm')), medianWidthMm: median(values('widthMm')),
    meanAreaMm2: mean(values('areaMm2')), medianAreaMm2: median(values('areaMm2')),
    meanElongation: mean(values('elongation')), meanCircularity: mean(values('circularity')),
    meanSolidity: mean(values('solidity')), meanFill: mean(values('fill')),
    diamondPct: percent(stats.diamondCount, known), shapeDiversity: known ? entropy : null,
    ...directions(complete), ...spacing(members, x1 - x0, y1 - y0, px, !areaMask),
    bandCount: areaMask ? null : bands.length, bandMembershipPct: areaMask ? null : percent(bands.reduce((sum, b) => sum + b.ids.length, 0), count),
    bandSpacingMm: median(bands.slice(1).map((b, i) => (b.t - bands[i].t) / px)),
    bandContinuityPct: bands.some(b => b.continuity == null) ? null : mean(bands.map(b => b.continuity)),
  };
  return { summary, bands, clipped: window.footprints?.clipped };
}

export function summarizePatterns(...args) {
  return analyzePatterns(...args).summary;
}
