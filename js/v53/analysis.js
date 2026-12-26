import { APP_VERSION } from '../config/citation.js';
import { runFissurePipelineV50, resolveLineSettings } from '../pipeline/analysis_v50.js';
import { measureNetwork } from './network.js';
import { withDepths } from './depth.js';
import { usable, flagged } from './result.js';

export function lowContrast({ width, height, data }) {
  if (Math.min(width, height) < 3) return true;
  for (let c = 0; c < 3; c++) {
    let lo = 255,
      hi = 0;
    for (let i = c; i < data.length; i += 4) {
      lo = Math.min(lo, data[i]);
      hi = Math.max(hi, data[i]);
      if (hi - lo >= 6) return false;
    }
  }
  return true;
}

const maskKeys = ['fissureMask', 'ridgeMask', 'sideMask', 'fissureSkeleton', 'ridgeSkeleton'];

export function runV53(cv, image, params, progress) {
  const { width, height } = image,
    size = width * height;
  const validLine = (line) =>
    Array.isArray(line) &&
    line.length >= 2 &&
    line.every(
      (q) =>
        Array.isArray(q) &&
        q.length === 2 &&
        q.every(Number.isFinite) &&
        q[0] >= -1 &&
        q[0] <= width &&
        q[1] >= -1 &&
        q[1] <= height,
    ) &&
    line.some(([x, y]) => x !== line[0][0] || y !== line[0][1]);
  const { stored, pxPerCm: p, snapshot, ...settings } = params;
  if (!(Number.isFinite(p) && p > 0)) throw Error('A positive finite scale is required');
  const begin = performance.now();
  const mask = (data) => (data ? { data, width, height } : null);
  const base = {
    snapshot,
    paramsUsed: { ...settings, pxPerCm: p },
    sourceVersion: stored?.sourceVersion ?? APP_VERSION,
    analysisVersion: APP_VERSION,
    lineSettings: resolveLineSettings(stored?.lineSettings ?? params.settings),
    nextDepthId: stored?.nextDepthId ?? 1,
    excludedDepthRecords: stored?.excludedDepthRecords ?? [],
    fissureDepthRecords: [],
    fissureDepths: {},
    fissureBottomPts: {},
    ridgeTopPtsList: [],
    vxRecords: [],
    fissureMetrics: [],
    vIndex: 0,
    xIndex: 0,
    vIndexFissure: 0,
    xIndexFissure: 0,
    vIndexRidge: 0,
    xIndexRidge: 0,
    reddishBrownDetected: false,
  };
  const records = stored?.fissureDepthRecords ?? [];
  function empty(status) {
    const a = {
      ...base,
      status,
      excludedDepthRecords: [
        ...base.excludedDepthRecords,
        ...records.map((raw) => ({ raw, reason: 'No measured network' })),
      ],
    };
    if (status !== 'zero_detected') return a;
    a.fissureMask = mask(new Uint8Array(size));
    a.ridgeMask = mask(new Uint8Array(size).fill(255));
    a.sideMask = mask(new Uint8Array(size));
    measureNetwork(cv, a, p);
    return withDepths(a, []);
  }
  let raw = stored;
  if (!raw) {
    if (lowContrast(image)) return empty('low_contrast');
    raw = runFissurePipelineV50(cv, image, { ...params, v53: true }, progress);
  }
  const a = { ...base };
  for (const key of maskKeys) a[key] = stored ? raw[key] : mask(raw[key]);
  const f = a.fissureMask?.data;
  let status = raw.status;
  if (!status && stored) {
    status = !f
      ? 'not_run'
      : lowContrast(image)
        ? 'low_contrast'
        : f.every(Boolean)
          ? 'mask_saturated'
          : f.some(Boolean)
            ? 'ok'
            : raw.fissureMetrics.length
              ? 'incomplete'
              : 'zero_detected';
  }
  status ??= 'ok';
  if (!usable(status)) return empty(flagged(status) || status === 'not_run' ? status : 'incomplete');
  if (status === 'zero_detected' && !stored) return empty(status);
  if (
    !f ||
    maskKeys.some(
      (k) => a[k] && (a[k].width !== width || a[k].height !== height || a[k].data.length !== size),
    )
  )
    return empty('incomplete');
  if (f.every(Boolean)) return empty('mask_saturated');
  if (status === 'zero_detected') {
    if (
      f.some(Boolean) ||
      raw.fissureMetrics.length ||
      a.sideMask?.data.some(Boolean) ||
      a.ridgeMask?.data.some((x) => !x)
    )
      return empty('incomplete');
    return empty(status);
  }
  if (
    !f.some(Boolean) ||
    !raw.fissureMetrics?.length ||
    !raw.fissureMetrics.every(
      (m) => raw.fissureBottomPts[m.id]?.length && raw.fissureBottomPts[m.id].every(validLine),
    ) ||
    !raw.ridgeTopPtsList.every(validLine)
  )
    return empty('incomplete');
  a.sideMask ??= mask(new Uint8Array(size));
  a.ridgeMask ??= mask(f.map((v, i) => (v || a.sideMask.data[i] ? 0 : 255)));
  for (const key of [
    'fissureMetrics',
    'fissureBottomPts',
    'ridgeTopPtsList',
    'vxRecords',
    'vIndex',
    'xIndex',
    'vIndexFissure',
    'xIndexFissure',
    'vIndexRidge',
    'xIndexRidge',
    'reddishBrownDetected',
    'intermediateMasks',
  ]) {
    a[key] = raw[key];
  }
  if (a.intermediateMasks) a.intermediateMasks = { ...a.intermediateMasks, width, height };
  a.status = status;
  try {
    measureNetwork(cv, a, p);
  } catch (error) {
    if (stored && error.message === 'Invalid mask partition') return empty('incomplete');
    throw error;
  }
  a.timingMs = performance.now() - begin;
  return withDepths(a, records);
}
