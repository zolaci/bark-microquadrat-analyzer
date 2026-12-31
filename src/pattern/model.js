import { marginPixels, restricted, validSamplingMask } from './area.js';
import { checkDimensions, checkScale } from '../algorithms/limits.js';

export const PATTERN_VERSION = 1;
export const MAX_OBJECTS = 1000;
export const MAX_VERTICES = 128;
export const lenticelTargets = ['acrossLenticel', 'warmLenticel', 'diamondLenticel'];
export const structures = ['stripe', 'plate', 'scale'];
const methods = [...lenticelTargets, ...structures, 'contrast', 'warm', 'groups', 'strips'];
export const kinds = ['lenticel', 'knob', 'other', 'unknown', ...structures];
export const shapes = ['round', 'ellipse', 'diamond', 'irregular', 'unknown'];
export const defaultSettings = Object.freeze({
  area: 'whole', target: 'mixed', tone: 'both', minMm: 0.8, maxMm: 80, sensitivity: 50,
  axisDeg: 0, marginMm: 0, useExamples: true,
});
export const defaultLayers = Object.freeze({ show: true, added: true, numbers: false, areaLayer: false, rejected: false });

function requireValid(value) {
  if (!value) throw Error('Invalid pattern analysis data');
}

export function validParameters(s) {
  const within = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
  return !!s && ['whole', 'ridge', 'fissure'].includes(s.area) && ['mixed', 'lenticel', 'knob', 'other', ...lenticelTargets, ...structures].includes(s.target) &&
    ['both', 'light', 'dark'].includes(s.tone) &&
    within(s.minMm, 0.01, 1000) && within(s.maxMm, 0.01, 1000) && s.minMm < s.maxMm &&
    Number.isInteger(s.sensitivity) && within(s.sensitivity, 1, 100) &&
    within(s.axisDeg, -90, 90) && within(s.marginMm, 0, 1000) &&
    typeof s.useExamples === 'boolean';
}

export function validSettings(s, width, height, pxPerCm) {
  return validParameters(s) && Math.min(width, height) - 2 * marginPixels(s.marginMm, pxPerCm) >= 1;
}

export function newPattern(settings) {
  return { version: PATTERN_VERSION, settings: { ...settings }, nextId: 1, objects: [], run: null };
}

export function newEdit(tool = 'review', selected = null, kind = 'unknown') {
  return { tool, selected, kind, draft: [] };
}

const turn = ([x, y], [a, b], [c, d]) => (a - x) * (d - y) - (b - y) * (c - x);

function crosses(a, b, c, d) {
  for (const i of [0, 1]) {
    if (Math.max(a[i], b[i]) < Math.min(c[i], d[i]) || Math.max(c[i], d[i]) < Math.min(a[i], b[i])) return false;
  }
  return turn(a, b, c) * turn(a, b, d) <= 0 && turn(c, d, a) * turn(c, d, b) <= 0;
}

// Native photo coordinates. A single point contributes to counts only.
export function validOutline(points, width, height) {
  if (!Array.isArray(points) || !points.length || points.length === 2 || points.length > MAX_VERTICES ||
      !points.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) &&
        p[0] >= 0 && p[0] <= width && p[1] >= 0 && p[1] <= height)) return false;
  if (points.length === 1) return true;
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    if (a[0] === b[0] && a[1] === b[1]) return false;
    area += a[0] * b[1] - a[1] * b[0];
    for (let j = i + 2; j < points.length; j++) {
      if (!i && j === points.length - 1) continue;
      if (crosses(a, b, points[j], points[(j + 1) % points.length])) return false;
    }
  }
  return Math.abs(area) >= 2;
}

export function contains(points, [x, y]) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [a, b] = points[i], [c, d] = points[j];
    if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) inside = !inside;
  }
  return inside;
}

export function hull(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  function half(list) {
    const stack = [];
    for (const p of list) {
      while (stack.length > 1 && turn(stack.at(-2), stack.at(-1), p) <= 0) stack.pop();
      stack.push(p);
    }
    stack.pop();
    return stack;
  }
  return [...half(sorted), ...half(sorted.reverse())];
}

// Split along the infinite line through two clicks. Reject a multi-piece
// cut rather than connecting two disconnected parts of a concave outline.
export function splitOutline(points, a, b) {
  const sides = [[], []];
  if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1) return null;
  let changes = 0, last;
  const signs = points.map(p => Math.sign(turn(a, b, p)));
  const nonzero = signs.filter(Boolean);
  last = nonzero.at(-1);
  for (const sign of nonzero) {
    if (sign !== last) changes++;
    last = sign;
  }
  if (changes !== 2) return null;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    const d = turn(a, b, p), e = turn(a, b, q);
    if (d >= 0) sides[0].push(p);
    if (d <= 0) sides[1].push(p);
    if (d * e < 0) {
      const t = d / (d - e);
      const hit = p.map((v, k) => v + t * (q[k] - v));
      sides.forEach(side => side.push(hit));
    }
  });
  return sides;
}

export function appendObjects(pattern, items) {
  const objects = [...pattern.objects];
  let nextId = pattern.nextId;
  for (const item of items) {
    if (objects.length >= MAX_OBJECTS) throw Error('Too many features');
    objects.push({ ...item, id: nextId++ });
  }
  return { ...pattern, objects, nextId };
}

// Reviewed features survive each search, including the negative examples.
// Only pending suggestions can be replaced by a subsequent detector run.
export function withDetections(pattern, result, width, height) {
  const matches = new Map((result.matches ?? []).map(m => [m.id, m]));
  const kept = pattern.objects.filter(o => o.status !== 'pending').map(o => {
    const match = matches.get(o.id);
    if (!match || o.source !== 'manual' || o.status !== 'accepted' || o.points.length !== 1) return o;
    requireValid(kinds.includes(match.kind) && validOutline(match.points, width, height) && contains(match.points, o.points[0]));
    return { ...o, points: match.points, kind: o.kind === 'unknown' ? match.kind : o.kind };
  });
  const suggestions = result.objects.slice(0, MAX_OBJECTS - kept.length).map(({ points, kind, score }) => {
    requireValid(points.length > 2 && validOutline(points, width, height) && kinds.includes(kind) &&
      Number.isFinite(score) && score >= 0 && score <= 1);
    return { points, kind, status: 'pending', source: 'detector', score, proposal: { points, kind } };
  });
  const run = {
    method: methods.includes(result.method) ? result.method : 'contrast',
    axisDeg: pattern.settings.axisDeg,
    truncated: result.truncated || suggestions.length < result.objects.length,
    examples: pattern.settings.useExamples ? result.examples ?? [] : [],
    found: suggestions.length,
  };
  return appendObjects({ ...pattern, objects: kept, run }, suggestions);
}

// Import only known fields. Never trust a saved summary, object count or
// screen position. Geometry and statistics are recomputed from the outlines.
export function restorePatterns(saved, width, height, pxPerCm, areaMask = null) {
  if (saved == null) return null;
  checkDimensions(width, height, true);
  checkScale(width, pxPerCm);
  // Version 1 archives written before the ridge option always sampled the full frame.
  const source = { area: 'whole', ...saved.settings };
  requireValid(saved.version === PATTERN_VERSION && validSettings(source, width, height, pxPerCm));
  if (restricted(source.area)) requireValid(validSamplingMask(areaMask, width, height, marginPixels(source.marginMm, pxPerCm)));
  requireValid(Array.isArray(saved.objects) && saved.objects.length <= MAX_OBJECTS);
  const settings = Object.fromEntries(Object.keys(defaultSettings).map(k => [k, source[k]]));
  const ids = new Set();
  const validId = n => Number.isSafeInteger(n) && n > 0 && n < 1e9;
  const objects = saved.objects.map(o => {
    requireValid(o && validId(o.id) && !ids.has(o.id));
    ids.add(o.id);
    requireValid(validOutline(o.points, width, height) && kinds.includes(o.kind) &&
      ['accepted', 'pending', 'rejected'].includes(o.status) &&
      ['manual', 'detector', 'split', 'merge'].includes(o.source) &&
      (o.shapeOverride == null || shapes.includes(o.shapeOverride)));
    const obj = { id: o.id, points: o.points, kind: o.kind, status: o.status, source: o.source };
    if (o.shapeOverride) obj.shapeOverride = o.shapeOverride;
    if (o.source === 'detector') {
      requireValid(Number.isFinite(o.score) && o.score >= 0 && o.score <= 1 &&
        o.proposal && kinds.includes(o.proposal.kind) && validOutline(o.proposal.points, width, height));
      obj.score = o.score;
      obj.proposal = { points: o.proposal.points, kind: o.proposal.kind };
    }
    return obj;
  });
  const { run, nextId } = saved;
  requireValid(validId(nextId) && objects.every(o => o.id < nextId));
  if (run) requireValid(typeof run.truncated === 'boolean' &&
    (run.axisDeg === undefined || (Number.isFinite(run.axisDeg) && Math.abs(run.axisDeg) <= 90)) &&
    Number.isInteger(run.found) && run.found >= 0 && run.found <= MAX_OBJECTS &&
    Array.isArray(run.examples) && run.examples.length <= MAX_OBJECTS && run.examples.every(validId));
  return { ...newPattern(settings), objects, nextId,
    run: run ? { truncated: run.truncated, found: run.found, examples: run.examples,
      method: methods.includes(run.method) ? run.method : 'contrast', axisDeg: run.axisDeg ?? settings.axisDeg } : null };
}
