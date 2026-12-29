import { hull } from './model.js';

// Planar measurements use the filled polygon. Sampling its edge vertices as
// an unweighted point cloud would bias both axes toward densely traced edges.
const pi = Math.PI;
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const validPoint = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const clamp01 = n => Math.min(1, Math.max(0, n));

function area(poly) {
  let sum = 0;
  for (let i = 2; i < poly.length; i++) sum += cross(poly[0], poly[i - 1], poly[i]);
  return Math.abs(sum) / 2;
}

export function boxGeometry(points) {
  // Translate the origin before summing to preserve small objects far from (0,0).
  const [ox, oy] = points[0];
  let twice = 0, perimeter = 0, sx = 0, sy = 0, xx = 0, xy = 0, yy = 0;
  let x = 0, y = 0;
  for (let i = 1; i <= points.length; i++) {
    const p = points[i % points.length];
    const u = p[0] - ox, v = p[1] - oy;
    const k = x * v - y * u;
    twice += k;
    sx += k * (x + u);
    sy += k * (y + v);
    xx += k * (x * x + x * u + u * u);
    yy += k * (y * y + y * v + v * v);
    xy += k * (2 * x * y + x * v + y * u + 2 * u * v);
    perimeter += Math.hypot(u - x, v - y);
    x = u; y = v;
  }
  if (Math.abs(twice) < 1e-8) throw new RangeError('Degenerate outline.');
  const cx = sx / (3 * twice), cy = sy / (3 * twice);
  const center = [cx + ox, cy + oy];
  xx = xx / (6 * twice) - cx * cx;
  yy = yy / (6 * twice) - cy * cy;
  xy = xy / (12 * twice) - cx * cy;
  let theta = Math.atan2(2 * xy, xx - yy) / 2;
  // Equal eigenvalues leave rotation undefined. Align to a farthest vertex
  // for comparing symmetric templates, without reporting a preferred axis.
  const isotropic = Math.hypot(xx - yy, 2 * xy) <= 1e-9 * (xx + yy);
  if (isotropic) {
    let radius = 0;
    for (const [px, py] of points) {
      const dx = px - center[0], dy = py - center[1];
      if (dx * dx + dy * dy > radius) {
        radius = dx * dx + dy * dy;
        theta = Math.atan2(dy, dx);
      }
    }
  }
  const c = Math.cos(theta), s = Math.sin(theta);
  let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
  for (const [px, py] of points) {
    const u = px * c + py * s, v = -px * s + py * c;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u);
    v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  if (u1 - u0 < v1 - v0) {
    theta += pi / 2;
    [u0, v0, u1, v1] = [v0, -u1, v1, -u0];
  }
  if (!(u1 > u0 && v1 > v0)) throw new RangeError('Invalid feature spans.');
  return {
    x: center[0], y: center[1], area: Math.abs(twice) / 2, major: u1 - u0, minor: v1 - v0,
    angle: theta, perimeter, isotropic, u0, v0, u1, v1,
  };
}

// Clip against the four half planes of the unit diamond |x|+|y| <= 1.
function diamondIntersection(poly) {
  for (const [u, v] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    if (!poly.length) return 0;
    const clipped = [];
    let a = poly.at(-1), d = 1 - u * a[0] - v * a[1];
    for (const b of poly) {
      const e = 1 - u * b[0] - v * b[1];
      if ((d > 0) !== (e > 0)) {
        const f = d / (d - e);
        clipped.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]);
      }
      if (e > 0) clipped.push(b);
      a = b; d = e;
    }
    poly = clipped;
  }
  return area(poly);
}

// Sum signed triangle areas inside the unit disc and circular sectors
// outside it, splitting every edge at its intersections with the circle.
function ellipseIntersection(poly) {
  let twice = 0;
  let [x, y] = poly.at(-1);
  for (const [u, v] of poly) {
    const dx = u - x, dy = v - y;
    const a = dx * dx + dy * dy;
    const b = x * dx + y * dy;
    const disc = b * b - a * (x * x + y * y - 1);
    const r = Math.sqrt(Math.max(0, disc));
    const lo = disc > 0 ? clamp01((-b - r) / a) : 0;
    const hi = disc > 0 ? clamp01((-b + r) / a) : 0;
    const k = x * v - y * u;
    if (lo > 0) twice += Math.atan2(k * lo, x * x + y * y + b * lo);
    twice += k * (hi - lo);
    if (hi < 1) twice += Math.atan2(k * (1 - hi), x * u + y * v + hi * (u * dx + v * dy));
    x = u; y = v;
  }
  return Math.abs(twice) / 2;
}

function classify(poly, solidity, elongation) {
  if (solidity < 0.78) return 'irregular';
  const a = area(poly), d = diamondIntersection(poly), e = ellipseIntersection(poly);
  const diamond = d / (a + 2 - d), ellipse = e / (a + pi - e);
  if (Math.abs(diamond - ellipse) < 0.06) {
    // Averaging a pointed tip rounds it off. For low-fill, ambiguous
    // contours, test a diamond with its tips just outside the fitted box.
    if (a / 4 <= 0.67) {
      const k = 1.1;
      const overlap = k*k * diamondIntersection(poly.map(([x, y]) => [x/k, y/k]));
      const fit = overlap / (a + 2*k*k - overlap);
      if (fit >= 0.82 && fit > ellipse + 0.02) return 'diamond';
    }
    return 'unknown';
  }
  if (diamond > ellipse && diamond >= 0.76) return 'diamond';
  if (ellipse > diamond && ellipse >= 0.82) return elongation < 1.2 - 1e-9 ? 'round' : 'ellipse';
  return 'irregular';
}

export function measureObject(points, pxPerCm, axisDeg = 0) {
  if (!Array.isArray(points) || !points.length || points.length === 2 || !points.every(validPoint) ||
      !Number.isFinite(pxPerCm) || pxPerCm <= 0 || !Number.isFinite(axisDeg)) {
    throw new RangeError('Invalid feature or calibration.');
  }
  if (points.length === 1) return {
    center: [...points[0]], shape: 'unknown', direction: 'unknown', angleDeg: null,
    lengthMm: null, widthMm: null, areaMm2: null, perimeterMm: null,
    elongation: null, fill: null, circularity: null, solidity: null,
  };
  const { x, y, angle: theta, perimeter, isotropic, area: areaPx, u0, v0, major: length, minor: width } = boxGeometry(points);
  const c = Math.cos(theta), s = Math.sin(theta);
  const normalized = points.map(([px, py]) => [
    2 * (px * c + py * s - u0) / length - 1,
    2 * (-px * s + py * c - v0) / width - 1,
  ]);
  const elongation = length / width, solidity = clamp01(areaPx / area(hull(points)));
  const shape = width < 3 - 1e-9 ? 'unknown' : classify(normalized, solidity, elongation);
  let angleDeg = null, direction = 'unknown';
  if (!isotropic && width >= 3 - 1e-9 && elongation >= 1.2 - 1e-9) {
    const angle = theta * 180 / pi - axisDeg;
    angleDeg = (angle % 180 + 180) % 180;
    if (angleDeg > 180 - 1e-9 || angleDeg < 1e-9) angleDeg = 0;
    direction = Math.min(angleDeg, 180 - angleDeg) <= 20 + 1e-9 ? 'transverse'
      : Math.abs(angleDeg - 90) <= 20 + 1e-9 ? 'axial' : 'oblique';
  }
  const unit = 10 / pxPerCm;
  return {
    center: [x, y], shape, angleDeg, direction, lengthMm: length * unit, widthMm: width * unit,
    areaMm2: areaPx * unit * unit, perimeterMm: perimeter * unit, elongation,
    fill: clamp01(areaPx / (length * width)),
    circularity: clamp01(4 * pi * areaPx / (perimeter * perimeter)), solidity,
  };
}
