const deg = 180 / Math.PI;
const sum = (items, fn) => items.reduce((total, x) => total + fn(x), 0);

export function orientation(samples) {
  const valid = samples.filter((s) => Number.isFinite(s.angle));
  const length = sum(valid, (s) => s.weight);
  if (!length) return { sigma: null, pattern: null, vertical: null };
  function harmonic(k) {
    const x = sum(valid, (s) => s.weight * Math.cos(k * s.angle)) / length;
    const y = sum(valid, (s) => s.weight * Math.sin(k * s.angle)) / length;
    return [Math.min(1, Math.hypot(x, y)), (Math.atan2(y, x) * deg) / k];
  }
  const [r2, axis] = harmonic(2),
    [r4, tilt] = harmonic(4);
  const sigma = r2 <= 1e-12 ? null : 1 - r2 < 1e-14 ? 0 : (Math.sqrt(-2 * Math.log(r2)) * deg) / 2;
  const pattern =
    r2 >= 0.55 && Math.abs(axis) >= 60
      ? 'Longitudinal'
      : r2 < 0.55 && r4 >= 0.45 && Math.abs(tilt) <= 22.5
        ? 'Tessellated'
        : 'Irregular';
  const vertical =
    (100 *
      sum(valid, (s) =>
        Math.abs(((((s.angle * deg) % 180) + 180) % 180) - 90) <= 45 + 1e-10 ? s.weight : 0,
      )) /
    length;
  return { sigma, pattern, vertical };
}

export function widthAt(a, [x, y]) {
  const { width: w, height: h } = a.fissureMask;
  x = Math.max(0, Math.min(w - 1, x));
  y = Math.max(0, Math.min(h - 1, y));
  const i = Math.floor(x),
    j = Math.floor(y);
  const row = (v) =>
    (1 - x + i) * a.widthMap[v * w + i] + (x - i) * a.widthMap[v * w + Math.min(i + 1, w - 1)];
  return (1 - y + j) * row(j) + (y - j) * row(Math.min(j + 1, h - 1));
}

export function polyline(points, p) {
  const pts = [points[0]],
    arc = [0];
  let pixels = 0;
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    if (!d) continue;
    pixels += d;
    pts.push(points[i]);
    arc.push(pixels / p);
  }
  function at(s) {
    if (s <= 0) return pts[0];
    if (s >= arc[arc.length-1]) return pts[pts.length-1];
    let lo = 0,
      hi = arc.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (arc[mid] <= s) lo = mid;
      else hi = mid;
    }
    const t = (s - arc[lo]) / (arc[hi] - arc[lo]);
    return pts[lo].map((v, i) => v + t * (pts[hi][i] - v));
  }
  return { pts, arc, at, length: pixels / p };
}

function sample(a, line, p, budget) {
  const { length, at } = polyline(line, p);
  if (!length) return [];
  const n = Math.ceil(length / 0.025),
    weight = length / n;
  budget.remaining -= n;
  if (!(budget.remaining >= 0)) throw Error("Too many line samples. Check image scale.");
  return Array.from({ length: n }, (_, i) => {
    const s = (i + 0.5) * weight;
    const [x, y] = at(s - 0.05),
      [u, v] = at(s + 0.05);
    const angle = Math.hypot(u - x, v - y) < 1e-10 ? NaN : Math.atan2(v - y, u - x);
    return { weight, angle, width: widthAt(a, at(s)) };
  });
}

function widths(samples, distribution = false) {
  const valid = samples.filter((s) => Number.isFinite(s.width) && s.width > 0);
  const total = sum(valid, (s) => s.weight);
  if (!total) return { mean_width_cm: null, width_sd_cm: null, max_width_cm: null };
  const mean = sum(valid, (s) => s.width * s.weight) / total;
  const stats = {
    mean_width_cm: mean,
    width_sd_cm: Math.sqrt(sum(valid, (s) => s.weight * (s.width - mean) ** 2) / total),
    max_width_cm: valid.reduce((mx, s) => Math.max(mx, s.width), 0),
  };
  if (distribution) {
    valid.sort((a, b) => a.width - b.width);
    let cumulative = 0;
    const centers = valid.map((s) => ((cumulative += s.weight) - 0.5 * s.weight) / total);
    function quantile(q) {
      const i = centers.findIndex((x) => x >= q);
      if (i < 0) return valid[valid.length-1].width;
      if (!i) return valid[0].width;
      const t = (q - centers[i - 1]) / (centers[i] - centers[i - 1]);
      return valid[i - 1].width + t * (valid[i].width - valid[i - 1].width);
    }
    stats.median = quantile(0.5);
    stats.iqr = quantile(0.75) - quantile(0.25);
    stats.p90 = quantile(0.9);
  }
  return stats;
}

export function edgeLength(mask, w) {
  let steps = 0,
    corners = 0;
  for (let i = 0; i < mask.length; i++) {
    const right = i % w < w - 1,
      below = i + w < mask.length;
    const across = right && mask[i] !== mask[i + 1],
      down = below && mask[i] !== mask[i + w];
    steps += Number(across) + Number(down);
    if (right && below) {
      const next = mask[i + w] !== mask[i + w + 1];
      if (across !== next) corners++;
      else if (across && down) corners += 2;
    }
  }
  return steps - (1 - Math.SQRT1_2) * corners;
}

export function measureNetwork(cv, a, p) {
  const { width: w, height: h, data: f } = a.fissureMask;
  const r = a.ridgeMask.data,
    s = a.sideMask.data;
  const counts = [0, 0, 0];
  for (let i = 0; i < f.length; i++) {
    const fi = +!!f[i],
      ri = +!!r[i],
      si = +!!s[i];
    if (fi + ri + si !== 1) throw Error('Invalid mask partition');
    counts[0] += fi;
    counts[1] += ri;
    counts[2] += si;
  }
  const src = cv.matFromArray(h, w, cv.CV_8U, f),
    dst = new cv.Mat();
  let enclosed;
  try {
    cv.distanceTransform(src, dst, cv.DIST_L2, 5);
    const factor = Math.fround(2 / p);
    a.widthMap = dst.data32F.map((x) => x * factor);
    src.data.set(r);
    const n = cv.connectedComponents(src, dst, 8, cv.CV_32S);
    const ids = dst.data32S,
      frame = new Set([0]);
    for (let x = 0; x < w; x++) {
      frame.add(ids[x]);
      frame.add(ids[(h - 1) * w + x]);
    }
    for (let y = 0; y < h; y++) {
      frame.add(ids[y * w]);
      frame.add(ids[(y + 1) * w - 1]);
    }
    enclosed = n - frame.size;
  } finally {
    src.delete();
    dst.delete();
  }
  const pooled = [];
  const budget = {remaining: 1_000_000};
  a.fissureMetrics = a.fissureMetrics.map((m) => {
    const lines = a.fissureBottomPts[m.id];
    const samples = lines.flatMap((line) => sample(a, line, p, budget));
    for (const point of samples) pooled.push(point);
    return { ...m, ...widths(samples), length_cm: sum(samples, (s) => s.weight) };
  });
  const [fissure, ridge, side] = counts.map((c) => c / p ** 2);
  a.network = {
    fissure,
    ridge,
    side,
    enclosed,
    edge: edgeLength(f, w) / p,
    length: sum(pooled, (s) => s.weight),
    ridgeLength: sum(a.ridgeTopPtsList, (line) => polyline(line, p).length),
    ...widths(pooled, true),
    ...orientation(pooled),
  };
  a.fissureOrientationVector = a.network.sigma;
}
