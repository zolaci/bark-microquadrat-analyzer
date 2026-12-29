import { inRidge } from './area.js';
import { measureObject, summarizePatterns, analyzePatterns, touchesEdge } from './metrics.js';

// Edits replace the pattern record. Zooming, panning and selecting a feature
// reuse the same measurements, including the union area and band fits.
const cache = new WeakMap();
export function patternResults({ pattern, imageInfo, pxPerCm, analysis }) {
  const { width, height } = imageInfo;
  const ridgeMask = pattern.settings.area === 'ridge' ? analysis?.ridgeMask : null;
  if (pattern.settings.area === 'ridge' && !ridgeMask) throw Error('Missing ridge mask.');
  const previous = cache.get(pattern);
  if (previous?.width === width && previous.height === height && previous.pxPerCm === pxPerCm &&
      previous.ridgeMask === ridgeMask) return previous;
  const { axisDeg, marginMm } = pattern.settings;
  const margin = marginMm * pxPerCm / 10;
  const visible = pattern.objects.filter(o => o.status !== 'rejected');
  const pending = visible.filter(o => o.status === 'pending').length;
  const accepted = visible.length - pending;
  const rejected = pattern.objects.length - visible.length;
  const { summary, bands, clipped } = analyzePatterns(visible, width, height, pxPerCm, axisDeg, marginMm, ridgeMask);
  const membership = new Map();
  bands.forEach((band, i) => band.ids.forEach(id => membership.set(id, i + 1)));
  const entries = pattern.objects.map(object => {
    const m = measureObject(object.points, pxPerCm, axisDeg);
    const [x, y] = m.center;
    const inside = x >= margin && y >= margin && x < width - margin && y < height - margin &&
      (!ridgeMask || inRidge(ridgeMask, x, y));
    return { object, ...m, inside, edge: touchesEdge(object.points, width, height) || !!clipped?.has(object.points),
      band: membership.get(object.id) ?? null };
  });
  const result = { width, height, pxPerCm, margin, ridgeMask, entries, bands, summary, accepted, pending, rejected };
  cache.set(pattern, result);
  return result;
}

export function patternSummaries(state) {
  const { summary, pending, width, height, ridgeMask } = patternResults(state);
  const { settings, objects } = state.pattern;
  const confirmed = pending ? summarizePatterns(objects.filter(o => o.status === 'accepted'),
    width, height, state.pxPerCm, settings.axisDeg, settings.marginMm, ridgeMask) : summary;
  return { reviewed: confirmed, inclusive: summary };
}
