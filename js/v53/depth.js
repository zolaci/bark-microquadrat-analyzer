import { polyline, widthAt } from './network.js';
import { percentile } from './colour.js';

export function depthWindow(segment, click, p) {
  if (!Array.isArray(click) || click.length !== 2 || !click.every(Number.isFinite))
    throw Error('Missing or invalid click location');
  const { pts, arc, at, length } = polyline(segment, p);
  let best = Infinity,
    centre,
    normal,
    point;
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i - 1],
      dx = pts[i][0] - x,
      dy = pts[i][1] - y;
    const d = Math.hypot(dx, dy);
    if (d <= 1e-10) continue;
    const u = dx / d,
      v = dy / d;
    const t = Math.max(0, Math.min(d, (click[0] - x) * u + (click[1] - y) * v));
    const q = [x + t * u, y + t * v];
    const dist = Math.hypot(q[0] - click[0], q[1] - click[1]);
    if (dist < best) {
      best = dist;
      point = q;
      normal = [-v, u];
      centre = arc[i - 1] + t / p;
    }
  }
  if (!point) throw Error('Fissure bottom has no length');
  const start = Math.max(0, centre - 1),
    end = Math.min(length, centre + 1);
  const knots = new Set([start, end, centre, ...arc.filter((x) => x > start && x < end)]);
  return { point, normal, start, end, sub: [...knots].sort((a, b) => a - b).map(at) };
}

function flank(a, [x, y], [u, v], p) {
  const { width: w, height: h } = a.sideMask;
  let start = null;
  for (let t = 0; t <= Math.hypot(w, h) + 1; t += 0.5) {
    const i = Math.floor(x + t * u + 0.5),
      j = Math.floor(y + t * v + 0.5);
    if (i < 0 || i >= w || j < 0 || j >= h) break;
    const k = j * w + i;
    if (start === null && a.fissureMask.data[k]) continue;
    if (!t) break;
    if (a.sideMask.data[k]) start ??= t;
    else return start !== null && a.ridgeMask.data[k] ? (t - start) / p : null;
  }
  return null;
}

function locate(a, r, p, fallback) {
  const fid = Number(r?.fid),
    idx = Number(r?.seg_idx);
  const segment = a.fissureBottomPts[fid]?.[idx];
  if (!segment || r.seg_idx == null) throw Error('No matching calibrated fissure bottom');
  const d = 'depth_cm' in r ? Number(r.depth_cm) : Number(r.depth_mm) / 10;
  if (!Number.isFinite(d) || d <= 0) throw Error('Invalid measured depth');
  if (r.depth_mm != null && (!Number.isFinite(Number(r.depth_mm)) || Math.abs(Number(r.depth_mm) - 10 * d) > 1e-6))
    throw Error('Inconsistent depth in millimetres and centimetres');
  const { point, normal, start, end, sub } = depthWindow(segment, r.click_pt, p);
  const old = r.sub_seg;
  if (
    old != null &&
    (!Array.isArray(old) ||
      old.length < 2 ||
      !old.every((q) => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite)) ||
      [[old[0], sub[0]], [old[old.length - 1], sub[sub.length - 1]]].some(
        ([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 1,
      ))
  ) {
    throw Error('Saved interval does not match the fissure bottom');
  }
  const width = widthAt(a, point);
  if (!Number.isFinite(width) || width <= 0) throw Error('No positive local width at projection');
  const sides =
    fallback === null
      ? []
      : [normal, normal.map((x) => -x)].map((dir) => {
          const side = flank(a, point, dir, p);
          if (side === null) a.fallbackCount++;
          return side ?? fallback;
        });
  return {
    ...r,
    fid,
    seg_idx: idx,
    depth_cm: d,
    depth_mm: d * 10,
    projected_pt: point,
    sub_seg: sub,
    s_start_cm: start,
    s_end_cm: end,
    length_cm: end - start,
    local_width_cm: width,
    depth_width_ratio: d / width,
    side_widths_cm: sides,
  };
}

// Sweep each branch separately. End events precede starts at the same coordinate.
function integrate(records) {
  const branches = new Map();
  for (const r of records) {
    const key = r.fid + ':' + r.seg_idx;
    if (!branches.has(key)) branches.set(key, []);
    branches.get(key).push([r.s_start_cm, 1, r], [r.s_end_cm, -1, r]);
  }
  let covered = 0,
    volume = 0,
    excess = 0;
  for (const events of branches.values()) {
    const active = new Map();
    let previous = 0;
    events.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2].id - b[2].id);
    for (const [s, type, r] of events) {
      const length = s - previous;
      if (length > 0 && active.size) {
        const means = [];
        for (const values of active.values())
          values.forEach((v, i) => {
            means[i] = (means[i] ?? 0) + v;
          });
        const [depth, width, ...sides] = means.map((v) => v / active.size);
        covered += length;
        volume += 0.5 * width * depth * length;
        for (const b of sides) excess += length * (Math.hypot(b, depth) - b);
      }
      if (type === 1) active.set(r.id, [r.depth_cm, r.local_width_cm, ...r.side_widths_cm]);
      else active.delete(r.id);
      previous = s;
    }
  }
  return { covered, volume, excess };
}

const recordId = (r) => (Number.isSafeInteger(+r?.id) && +r.id > 0 ? +r.id : 0);
export function withDepths(analysis, records) {
  const { length, side } = analysis.network;
  const p = analysis.paramsUsed.pxPerCm;
  const area = analysis.fissureMask.data.length / p ** 2;
  const fallback = side && length ? side / (2 * length) : null;
  const a = {
    ...analysis,
    fissureDepths: {},
    fissureDepthRecords: [],
    excludedDepthRecords: [...analysis.excludedDepthRecords],
    fallbackCount: 0,
    depthToWidthRatio: null,
    depthIqr: null,
    measuredLength: 0,
    measuredPct: length ? 0 : null,
    volume: null,
    volumeDensity: null,
    estimatedSideArea3dCm2: null,
    rugosityIndex: null,
    ratio3d: null,
  };
  for (const raw of records) a.nextDepthId = Math.max(a.nextDepthId, recordId(raw) + 1);
  for (const raw of records) {
    try {
      const r = locate(a, raw, p, fallback);
      r.id = recordId(raw);
      if (!r.id || r.id in a.fissureDepths) r.id = a.nextDepthId++;
      a.fissureDepths[r.id] = r.depth_cm;
      a.fissureDepthRecords.push(r);
    } catch (error) {
      a.excludedDepthRecords.push({ raw, reason: error.message });
    }
  }
  const ratios = a.fissureDepthRecords.map((r) => r.depth_width_ratio);
  if (!ratios.length) return a;
  a.depthToWidthRatio = percentile(ratios, 0.5);
  if (ratios.length > 1) a.depthIqr = percentile(ratios, 0.75) - percentile(ratios, 0.25);
  const { covered, volume, excess } = integrate(a.fissureDepthRecords);
  a.measuredLength = Math.min(covered, length);
  a.measuredPct = Math.min(100, (100 * covered) / length);
  a.volume = volume;
  a.volumeDensity = volume / area;
  if (side > 0) {
    a.estimatedSideArea3dCm2 = side + excess;
    a.ratio3d = (side + excess) / side;
    a.rugosityIndex = 1 + excess / area;
  }
  return a;
}
