const clip = (x) => Math.max(0, Math.min(1, x));
const f = Math.fround;

export function percentile(values, fraction) {
  const sorted = values.slice().sort((a, b) => a - b);
  const position = (sorted.length - 1) * fraction;
  const i = Math.floor(position);
  return sorted[i] + (position - i) * (sorted[Math.ceil(position)] - sorted[i]);
}

export function linkColour(cv, seed, scale, round) {
  const axial = Math.max(3, round(0.15 * scale) | 1);
  const diagonal = Math.max(3, round((0.15 * scale) / Math.SQRT2) | 1);
  const joined = new cv.Mat(),
    closed = new cv.Mat();
  const labels = new cv.Mat(),
    stats = new cv.Mat(),
    centers = new cv.Mat();
  try {
    // Mat.clone() shares the backing pixels in this binding.
    seed.copyTo(joined);
    for (const [w, h, step] of [
      [axial, 1, 1],
      [1, axial, 1],
      [diagonal, diagonal, diagonal + 1],
      [diagonal, diagonal, diagonal - 1],
    ]) {
      const kernel = cv.Mat.zeros(h, w, cv.CV_8U);
      try {
        const offset = step === diagonal - 1 ? diagonal - 1 : 0;
        for (let i = 0; i < Math.max(w, h); i++) kernel.data[offset + i * step] = 1;
        cv.morphologyEx(seed, closed, cv.MORPH_CLOSE, kernel, new cv.Point(-1, -1), 1, cv.BORDER_REPLICATE);
        cv.bitwise_or(joined, closed, joined);
      } finally {
        kernel.delete();
      }
    }
    const n = cv.connectedComponentsWithStats(joined, labels, stats, centers, 8, cv.CV_32S);
    const keep = new Uint8Array(n),
      limit = Math.max(5, 0.3 * scale);
    for (let i = 1; i < n; i++) {
      const [x, y, w, h, area] = stats.data32S.subarray(5 * i, 5 * i + 5);
      if (area < Math.max(10, Math.floor(limit / 2))) continue;
      if (Math.max(w, h) >= limit * Math.SQRT2) keep[i] = 255;
      else if (Math.hypot(w, h) >= limit) {
        const points = new cv.Mat(area, 1, cv.CV_32SC2);
        try {
          let k = 0;
          for (let j = 0; j < h; j++)
            for (let u = 0; u < w; u++) {
              if (labels.data32S[(y + j) * seed.cols + x + u] !== i) continue;
              points.data32S[k++] = u;
              points.data32S[k++] = j;
            }
          const size = cv.minAreaRect(points).size;
          if (Math.max(size.width, size.height) + 1 >= limit) keep[i] = 255;
        } finally {
          points.delete();
        }
      }
    }
    const out = joined.data,
      ids = labels.data32S;
    for (let i = 0; i < out.length; i++) out[i] = keep[ids[i]];
    return joined.clone();
  } finally {
    for (const m of [joined, closed, labels, stats, centers]) m.delete();
  }
}

export function lateralGain(cv, lab, scale) {
  const W = lab.cols,
    H = lab.rows;
  if (W < 16) return null;
  const w = Math.max(4, W >> 2),
    h = Math.max(1, H >> 2);
  const sx = Math.max(0.5, (0.4 * scale * w) / W),
    sy = Math.max(0.5, (0.6 * scale * h) / H);
  const light = new cv.Mat(H, W, cv.CV_8U);
  const small = new cv.Mat(),
    bg = new cv.Mat(),
    full = new cv.Mat();
  const shoulders = new cv.Mat(h, 2, cv.CV_32F);
  try {
    const L = light.data,
      src = lab.data;
    for (let i = 0; i < L.length; i++) L[i] = src[i * 3];
    cv.resize(light, small, new cv.Size(w, h), 0, 0, cv.INTER_AREA);
    small.convertTo(small, cv.CV_32F);
    cv.GaussianBlur(small, bg, new cv.Size(0, 0), sx, sy);
    const middle = [],
      raw = [],
      band = Math.max(1, w >> 3);
    const B = bg.data32F,
      S = small.data32F;
    for (let y = 0; y < h; y++) {
      const i = y * w;
      for (let x = w >> 2; x < (3 * w) >> 2; x++) {
        middle.push(B[i + x]);
        raw.push(S[i + x]);
      }
      shoulders.data32F[y * 2] = percentile(S.subarray(i, i + band), 0.7);
      shoulders.data32F[y * 2 + 1] = percentile(S.subarray(i + w - band, i + w), 0.7);
    }
    const reference = percentile(middle, 0.5),
      inside = percentile(raw, 0.7);
    if (reference <= 0 || inside <= 0) return null;
    cv.GaussianBlur(shoulders, shoulders, new cv.Size(1, 0), sy);
    const strength = shoulders.data32F.map((v, i) => {
      const outer = Math.floor(i / 2) * w + (i % 2) * (w - 1);
      const q = Math.max(f(v / inside), f(bg.data32F[outer] / reference));
      return clip(f(f(f(0.9) - q) / f(0.1)));
    });
    if (!strength.some(Boolean)) return null;
    const gain = small.data32F;
    for (let i = 0; i < gain.length; i++) {
      const x = f(((i % w) + 0.5) / w);
      const taper = clip(f(f(f(0.3) - Math.min(x, f(1 - x))) / f(0.15)));
      const a = strength[2 * Math.floor(i / w) + Number(x >= 0.5)];
      gain[i] =
        1 +
        f(
          f(a * taper) * (Math.min(2.6, Math.max(1, f(f(0.9 * reference) / Math.max(1, bg.data32F[i])))) - 1),
        );
    }
    cv.resize(small, full, new cv.Size(W, H), 0, 0, cv.INTER_LINEAR);
    return { map: full.data32F.slice(), reference };
  } finally {
    for (const m of [light, small, bg, full, shoulders]) m.delete();
  }
}

export function correctRidge(data, gain) {
  if (!gain) return;
  for (let i = 0; i < data.length; i++) {
    const boost = f(1 + f(f(1.2) * (gain[i] - 1)));
    data[i] = Math.min(255, f(data[i] * boost));
  }
}
