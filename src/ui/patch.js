// Pick a final mask on the main thread. Only this mask is cloned for the worker.
export function patchInput(a, click, scale) {
  const [x, y] = click.map(Math.floor);
  for (const kind of ['fissure', 'ridge', 'side']) {
    const mask = a[kind + 'Mask'];
    if (!mask || x < 0 || y < 0 || x >= mask.width || y >= mask.height || !mask.data[y * mask.width + x])
      continue;
    const input = { kind, mask, click, scale };
    if (kind === 'fissure')
      return { ...input, metrics: a.fissureMetrics ?? [], paths: a.fissureBottomPts ?? {} };
    if (kind === 'ridge') return { ...input, paths: a.ridgeTopPtsList ?? [] };
    return input;
  }
  return null;
}

function fissure({ metrics, paths, click }, inside) {
  // Smoothing can join two original IDs. Use the closest matching fissure bottom.
  let nearest = Infinity,
    match;
  for (const m of metrics) {
    for (const line of paths[m.id] ?? []) {
      for (let j = 1; j < line.length; j++) {
        const [x, y] = line[j - 1],
          dx = line[j][0] - x,
          dy = line[j][1] - y;
        const u = click[0] - x,
          v = click[1] - y;
        const t = Math.max(0, Math.min(1, (dx * u + dy * v) / (dx * dx + dy * dy || 1)));
        const d = Math.hypot(u - dx * t, v - dy * t);
        if (d < nearest && (inside(x + t * dx, y + t * dy) || inside(x, y) || inside(...line[j]))) {
          nearest = d;
          match = m;
        }
      }
    }
  }
  // Older sessions can retain measurements without a saved fissure bottom.
  if (!match) match = metrics.find((m) => inside(m.cx_px, m.cy_px));
  if (!match) return {};
  return {
    id: match.id,
    area: match.area_cm2,
    width: match.mean_width_cm,
    length: match.length_cm,
    lines: paths[match.id] ?? [],
  };
}

// Split each segment at pixel boundaries so sparse polylines cannot bridge gaps.
function ridge({ paths, scale, mask }, inside, dist) {
  let total = 0,
    width = 0,
    count = 0;
  const lines = [];
  for (const line of paths) {
    let run = null;
    for (const [x, y] of line)
      if (inside(x, y)) {
        width += 2 * dist[Math.round(y) * mask.width + Math.round(x)];
        count++;
      }
    for (let i = 1; i < line.length; i++) {
      const [x, y] = line[i - 1],
        dx = line[i][0] - x,
        dy = line[i][1] - y;
      const cuts = [0, 1];
      for (const [a, d] of [
        [x, dx],
        [y, dy],
      ]) {
        const lo = Math.min(a, a + d),
          hi = Math.max(a, a + d);
        for (let b = Math.floor(lo + 0.5) + 0.5; b < hi; b++) cuts.push((b - a) / d);
      }
      cuts.sort((a, b) => a - b);
      const at = (t) => [x + t * dx, y + t * dy];
      for (let j = 1; j < cuts.length; j++) {
        const a = cuts[j - 1],
          b = cuts[j];
        if (b <= a) continue;
        if (!inside(...at((a + b) / 2))) {
          run = null;
          continue;
        }
        if (!run) {
          run = [at(a)];
          lines.push(run);
        }
        run.push(at(b));
        total += (b - a) * Math.hypot(dx, dy);
      }
    }
  }
  return { lines, length: total / scale, width: count ? width / count / scale : null };
}

// Keep at most one class and 24 MiB. The client assigns each immutable
// mask a new ID, even when two images have the same dimensions.
function components(cv, input, cache) {
  const {kind,mask,maskId} = input;
  if (maskId && cache?.current?.maskId === maskId && cache.current.kind === kind)
    return cache.current;
  if (cache) cache.current = null;
  const src = cv.matFromArray(mask.height,mask.width,cv.CV_8U,mask.data);
  const labels = new cv.Mat(), stats = new cv.Mat(), centers = new cv.Mat(), dist = new cv.Mat();
  try {
    cv.connectedComponentsWithStats(src, labels, stats, centers, 8, cv.CV_32S);
    if (kind === 'ridge') cv.distanceTransform(src,dist,cv.DIST_L2,5);
    const result = {kind,maskId, ids:labels.data32S.slice(), table:stats.data32S.slice(),
      distances:kind === 'ridge' ? dist.data32F.slice() : null};
    const bytes = result.ids.byteLength + result.table.byteLength + (result.distances?.byteLength || 0);
    if (cache && maskId && bytes <= 24 * 1024 ** 2) cache.current = result;
    return result;
  } finally {
    for (const m of [src,labels,stats,centers,dist]) m.delete();
  }
}

export function inspectPatch(cv, input, cache) {
  if (!input) return null;
  const {kind,mask,scale,click} = input;
  const {width:w} = mask;
  const {ids,table,distances} = components(cv,input,cache);
  let points;
  try {
    const id = ids[Math.floor(click[1]) * w + Math.floor(click[0])];
    if (!id) return null;
    const [x,y,bw,bh,n] = table.subarray(5*id,5*id+5);
    const patch = {
      kind,
      id,
      click,
      area: n / scale ** 2,
      bbox: { x, y, w: bw, h: bh },
      lines: [],
      width: null,
      length: null,
    };
    if (kind === 'side') points = new cv.Mat(n, 1, cv.CV_32SC2);
    const xy = points?.data32S;
    const pixels = new Uint8Array(bw * bh);
    let k = 0;
    for (let j = 0; j < bh; j++) {
      for (let i = 0; i < bw; i++) {
        if (ids[(j + y) * w + i + x] !== id) continue;
        pixels[j * bw + i] = 1;
        if (xy) {
          xy[k++] = x + i;
          xy[k++] = y + j;
        }
      }
    }
    patch.pixels = pixels;
    if (points) {
      const size = cv.minAreaRect(points).size;
      return {
        ...patch,
        width: Math.min(size.width, size.height) / scale,
        length: Math.max(size.width, size.height) / scale,
      };
    }
    const inside = (u, v) => {
      const i = Math.round(u),
        j = Math.round(v);
      return i >= x && i < x + bw && j >= y && j < y + bh && ids[j * w + i] === id;
    };
    return { ...patch, ...(kind === 'ridge' ? ridge(input, inside, distances) : fissure(input, inside)) };
  } finally {
    points?.delete();
  }
}

// One byte per pixel in the current bounding box. Hits inside a hole or on a
// neighbouring component must trigger a new lookup, even for the same class.
export function containsPixel(patch, point) {
  if (!patch?.pixels || !point) return false;
  const { x, y, w, h } = patch.bbox;
  const col = Math.floor(point[0]) - x,
    row = Math.floor(point[1]) - y;
  return col >= 0 && col < w && row >= 0 && row < h && !!patch.pixels[row * w + col];
}
