import { marginPixels, restricted, samplingMask, inSamplingMask } from './area.js';
import { measureObject, reportedShape, summarizePatterns, analyzePatterns, touchesEdge } from './metrics.js';

// Review replaces outlines rather than changing their points in place.
// Reuse geometry for unchanged outlines across decisions, including undo.
// Counts, class membership and coverage still use the current frame and mask.
const measurements = new WeakMap();
function measure(points, pxPerCm, axisDeg) {
  const cached = measurements.get(points);
  if (cached?.scale === pxPerCm && cached.axis === axisDeg) return cached.value;
  const value = measureObject(points, pxPerCm, axisDeg);
  measurements.set(points, { scale: pxPerCm, axis: axisDeg, value });
  return value;
}

// Edits replace the pattern record. Zooming, panning and selecting a feature
// reuse the same measurements, including the union area and band fits.
const cache = new WeakMap();
export function patternResults({ pattern, imageInfo, pxPerCm, analysis }) {
  const { width, height } = imageInfo;
  const areaMask = samplingMask(analysis, pattern.settings.area);
  if (restricted(pattern.settings.area) && !areaMask) throw Error('Missing sampling mask.');
  const previous = cache.get(pattern);
  if (previous?.width === width && previous.height === height && previous.pxPerCm === pxPerCm &&
      previous.areaMask === areaMask) return previous;
  const { axisDeg, marginMm } = pattern.settings;
  const margin = marginPixels(marginMm, pxPerCm);
  const visible = pattern.objects.filter(o => o.status !== 'rejected');
  const pending = visible.filter(o => o.status === 'pending').length;
  const accepted = visible.length - pending;
  const rejected = pattern.objects.length - visible.length;
  const { summary, bands, clipped } = analyzePatterns(visible, width, height, pxPerCm, axisDeg, marginMm, areaMask, measure);
  const membership = new Map();
  bands.forEach((band, i) => band.ids.forEach(id => membership.set(id, i + 1)));
  const entries = pattern.objects.map(object => {
    const m = measure(object.points, pxPerCm, axisDeg);
    const [x, y] = m.center;
    const inside = x >= margin && y >= margin && x < width - margin && y < height - margin &&
      (!areaMask || inSamplingMask(areaMask, x, y));
    const edge = touchesEdge(object.points, width, height) || !!clipped?.has(object.points);
    return { object, ...m, inside, edge, reportedShape: reportedShape(object, m, edge),
      band: membership.get(object.id) ?? null };
  });
  const result = { width, height, pxPerCm, margin, areaMask, entries, bands, summary, accepted, pending, rejected };
  cache.set(pattern, result);
  return result;
}

export function patternSummaries(state) {
  const { summary, pending, width, height, areaMask } = patternResults(state);
  const { settings, objects } = state.pattern;
  const confirmed = pending ? summarizePatterns(objects.filter(o => o.status === 'accepted'),
    width, height, state.pxPerCm, settings.axisDeg, settings.marginMm, areaMask, measure) : summary;
  return { reviewed: confirmed, inclusive: summary };
}
