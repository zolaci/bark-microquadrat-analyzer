import { repeatedCores } from './repeated.js';
import { marginPixels, restricted, validSamplingMask } from './area.js';
import { checkDimensions, checkScale } from '../algorithms/limits.js';
import { structureSearch } from './structures.js';
import { contains, structures, lenticelTargets, MAX_OBJECTS, defaultSettings, validSettings } from './model.js';
import { fieldMean, searchDomain } from './summed.js';
import { lenticelSearch, texturedSearch } from './textured.js';
import { reliefCandidates } from './relief.js';
import { flood, outline, shape } from './detectorShape.js';

const clamp = x => Math.max(0, Math.min(1, x));
const strongerFirst = (a, b) => b.score - a.score;

// 255 × 13 MP fits in a Uint32. Share the integral image between all
// scales, including the small probes used to test each candidate's border.
function luminance(image) {
  const { width, height, data } = image;
  const table = new Uint32Array((width+1)*(height+1));
  return fieldMean(table, image, (_, __, i) =>
    (77 * data[i] + 150 * data[i+1] + 29 * data[i+2] + 128) >> 8);
}

// Require a contrast of the same sign around the object. Long cracks and
// the bright flank of a dark edge rarely have a closed, consistent rim.
function appearance(f, image, mean, sign) {
  const { width, height, included } = image;
  const { x, y, major, minor, angle } = f;
  const c = Math.cos(angle), s = Math.sin(angle), r = Math.floor(minor / 8);
  if (!included(Math.floor(y)*width+Math.floor(x))) return false;
  const center = mean(Math.floor(x), Math.floor(y), r);
  let total = 0, sum = 0, squares = 0, good = 0;
  for (let j = 0; j < 16; j++) {
    const a = j * Math.PI / 8;
    const u = (major * 0.73 + 1) * Math.cos(a), v = (minor * 0.73 + 1) * Math.sin(a);
    const i = Math.floor(x + u*c - v*s), k = Math.floor(y + u*s + v*c);
    if (i < 0 || k < 0 || i >= width || k >= height || !included(k*width+i)) continue;
    const d = sign * (center - mean(i, k, r));
    if (d >= 5) good++;
    total++;
    sum += d;
    squares += d*d;
  }
  if (total < 10 || good < total * 0.69) return false;
  const contrast = sum / total;
  if (contrast < 5) return false;
  f.contrast = contrast;
  f.sign = sign;
  f.level = center;
  f.rim = good / total;
  f.noise = Math.sqrt(Math.max(0, squares / total - contrast * contrast));
  return true;
}

function classify(f) {
  // Shape hints for review, not anatomical identifications.
  if (f.aspect >= 1.8 || f.fill <= 0.64) return 'lenticel';
  if (f.aspect <= 1.45 && f.fill >= 0.68 && f.fill < 0.9) return 'knob';
  return 'unknown';
}

function evaluate(f, image, mean, sign, axis) {
  if (f.minor < 2 || f.aspect > 8 || f.solidity < 0.63) return false;
  if (!appearance(f, image, mean, sign)) return false;
  const separation = f.contrast / (f.contrast + f.noise + 1.5 * f.texture + 8);
  const axial = (1 - Math.abs(Math.cos(f.angle - axis))) * clamp((f.aspect - 2) / 3);
  // A tapered axial diamond can be as long as a fissure segment. Reduce
  // the axial penalty for low box fill while retaining the rim checks.
  const axialWeight = f.fill <= 0.64 ? 0.15 : 0.30;
  const irregularity = clamp((1 - f.solidity) / 0.37);
  f.score = clamp(0.56 * separation + 0.23 * clamp(f.contrast / 35) +
    0.21 * f.rim - 0.30 * irregularity - axialWeight * axial);
  f.kind = classify(f);
  return true;
}

function samePosition(a, b) {
  const dx = a.x - b.x, dy = a.y - b.y;
  if (Math.abs(dx) > a.major || Math.abs(dy) > a.major) return false;
  const c = Math.cos(a.angle), s = Math.sin(a.angle);
  return Math.abs(dx*c + dy*s) < a.major * 0.52 && Math.abs(dy*c - dx*s) < a.minor * 0.52;
}

function similarity(a, b) {
  if (a.sign !== b.sign) return 0;
  const size = Math.log(a.major / b.major), elongation = Math.log(a.aspect / b.aspect);
  return Math.exp(-2 * size * size - 3 * elongation * elongation -
    ((a.level - b.level) / 48) ** 2 - ((a.contrast - b.contrast) / 55) ** 2 -
    ((a.fill - b.fill) / 0.18) ** 2);
}

function rank(candidates, examples, config, image, mean, truncated) {
  const { sensitivity, useExamples } = config;
  const target = lenticelTargets.includes(config.target) ? 'lenticel' : config.target;
  const matches = [];
  const templates = [];
  for (const { points, status, kind, id, source } of examples) {
    if (!points?.length || (status !== 'accepted' && status !== 'rejected')) continue;
    const marker = points.length > 2 ? shape(points) : { x: points[0][0], y: points[0][1] };
    if (!marker || !image.eligible(marker.x, marker.y)) continue;
    let match = null;
    for (const f of candidates) {
      if (!marker.major && source === 'manual' && status === 'accepted') {
        // Do not snap a hand mark onto a neighbouring feature or grow
        // two centres into the same outline. Use the filled-area centroid.
        if (f.seen || !contains(f.points, points[0])) continue;
        const distance = Math.hypot(f.x-marker.x, f.y-marker.y) / f.major;
        if (distance <= 0.40 && (!match || distance < match.distance)) match = { f, distance };
        continue;
      }
      if (!samePosition(f, marker) && (!marker.major || !samePosition(marker, f))) continue;
      f.seen = true;
      if (!match || match.score < f.score) match = f;
    }
    if (match?.f) {
      match = match.f;
      matches.push({ id, points: match.points, kind: match.kind });
      for (const f of candidates) {
        if (samePosition(f, match) || samePosition(match, f)) f.seen = true;
      }
    }
    // A point can teach appearance only if we found its component. For a
    // manually outlined example we can also sample its own centre and rim.
    if (!useExamples) continue;
    if (!match && marker.major && (appearance(marker, image, mean, 1) || appearance(marker, image, mean, -1)))
      match = marker;
    if (match) templates.push({ match, status, kind, id });
  }
  const eligible = [];
  for (const f of candidates) {
    if (f.seen) continue;
    let positive = 0, negative = 0, suggested;
    for (const { match, status, kind } of templates) {
      const likeness = similarity(f, match);
      if (status === 'rejected') negative = Math.max(negative, likeness);
      else if (likeness > positive) {
        positive = likeness;
        suggested = kind;
      }
    }
    if (positive >= 0.55 && positive > negative && suggested && suggested !== 'unknown') f.kind = suggested;
    if (target === 'other') f.kind = 'other';
    if (target !== 'mixed' && f.kind !== target) continue;
    f.score = clamp(f.score + 0.24 * positive - 0.5 * negative);
    if (f.score >= 0.85 - 0.0045 * sensitivity) eligible.push(f);
  }
  eligible.sort(strongerFirst);
  const selected = [];
  for (const f of eligible) {
    if (!structures.includes(config.target) && selected.some(other => samePosition(f, other) || samePosition(other, f))) continue;
    if (selected.length === MAX_OBJECTS) {
      truncated = true;
      break;
    }
    selected.push(f);
  }
  const output = { objects: selected.map(result), truncated };
  // Only matched examples can affect the search score. A rejected centre
  // on a blank patch still masks that location, but supplies no template.
  if (matches.length) output.matches = matches;
  if (examples.length) output.examples = templates.map(t => t.id);
  return output;
}

const result = ({ points, kind, score }) => ({ points, kind, score });

export function detectPatterns(imageData, pxPerCm, settings, examples = [], progress = () => {}, areaMask = null) {
  const { width: w, height: h, data } = imageData;
  checkDimensions(w, h, true);
  checkScale(w, pxPerCm);
  if (data?.length !== 4 * w * h) throw Error('Expected an RGBA image.');
  const config = { ...defaultSettings, ...(settings?.target === 'stripe' ? { tone: 'light' } : {}), ...settings };
  if (!validSettings(config, w, h, pxPerCm)) throw Error('Invalid pattern detection settings.');
  const { minMm, maxMm, sensitivity, tone, axisDeg } = config;
  const axis = axisDeg * Math.PI / 180;
  const minPx = Math.max(2, minMm * pxPerCm / 10), maxPx = Math.min(Math.hypot(w, h), maxMm * pxPerCm / 10);
  progress(0);
  const masked = restricted(config.area);
  if (masked && !validSamplingMask(areaMask, w, h, marginPixels(config.marginMm, pxPerCm)))
    throw Error('A nonempty ' + config.area + ' mask is required.');
  const image = searchDomain(imageData, masked ? areaMask : null);
  const mean = luminance(image);
  const mask = new Int32Array(w*h);
  const px = pxPerCm / 10;
  if (structures.includes(config.target)) {
    const features = structureSearch(image, mean, mask, config);
    progress(85);
    // The full height of a stripe or a clipped plate can exceed the
    // standard 80 mm search range for small features.
    const output = rank(features, examples, config, image, mean, features.length >= 4*MAX_OBJECTS);
    progress(100);
    return { ...output, method: config.target };
  }
  function withRepetitions(features) {
    const field = repeatedCores(image, mean, mask, px, config, appearance);
    if (!field) return features;
    const extra = field.features.filter(f => f.major >= minPx && f.major <= maxPx);
    return extra.length ? features.filter(field.supported).concat(extra) : features;
  }
  if (lenticelTargets.includes(config.target)) {
    const features = config.target === 'diamondLenticel'
      ? reliefCandidates(image, mean, mask, px, config)
      : lenticelSearch(image, mean, mask, px, config);
    progress(85);
    const output = rank(withRepetitions(features.filter(f => f.major >= minPx && f.major <= maxPx)),
      examples, config, image, mean, features.length >= 4 * MAX_OBJECTS);
    progress(100);
    return { ...output, method: config.target };
  }
  let field = null;
  if (tone !== 'light' && config.target !== 'knob' && px >= 3 && minPx <= maxPx) {
    field = texturedSearch(image, mean, mask, px, config);
    if (field && tone === 'dark') {
      progress(85);
      const features = field.features.filter(f => f.major >= minPx && f.major <= maxPx);
      const output = rank(features, examples, config, image, mean, false);
      progress(100);
      return { ...output, method: field.method };
    }
  }
  const left = new Int32Array(h).fill(w), right = new Int32Array(h);
  // Grouping on textured bark models shadows or warmth. Neither is
  // evidence that the photograph contains no bright objects. Keep the
  // grouped outlines and search the remaining polarities at native scale.
  const grouped = field?.features.filter(f => f.major >= minPx && f.major <= maxPx) ?? [];
  if (config.target === 'knob' && tone === 'both') {
    grouped.push(...reliefCandidates(image, mean, mask, px, config)
      .filter(f => f.major >= minPx && f.major <= maxPx));
  }
  const searchDark = tone !== 'light' && (!field || field.method === 'warm');
  const candidates = [];
  let truncated = false;
  const bands = Math.max(1, Math.ceil(Math.log(maxPx / minPx) / Math.log(3)));
  const threshold = 20 - 0.16 * sensitivity;
  progress(10);
  for (let band = 0; band < bands && minPx <= maxPx; band++) {
    const lo = minPx * 3 ** band, hi = Math.min(maxPx, lo * 3);
    const r = Math.floor(lo / 12), outer = Math.ceil(hi * 0.8);
    for (let y = 1; y < h-1; y++) {
      for (let x = 1, p = y*w+1; x < w-1; x++, p++) {
        if (!image.included(p)) {
          mask[p] = 0;
          continue;
        }
        const d = mean(x, y, r) - mean(x, y, outer);
        mask[p] = d >= threshold && tone !== 'dark' ? 1
          : d <= -threshold && searchDark ? 2 : 0;
      }
    }
    progress(Math.round(10 + 80 * (band + 0.5) / bands));
    for (let p = w + 1; p < mask.length-w; p++) {
      if (mask[p] <= 0) continue;
      const polarity = mask[p];
      const { x0, x1, y0, y1, count } = flood(mask, w, p, polarity);
      const dx = x1-x0+1, dy = y1-y0+1;
      if (count < Math.max(5, lo * lo / 24) || x0 <= 1 || x1 >= w-2 || y0 <= 1 || y1 >= h-2 ||
          Math.max(dx,dy) > hi * 1.42 || Math.hypot(dx,dy) < lo || count < dx * dy * 0.20) continue;
      const sign = polarity === 1 ? 1 : -1;
      const x = (x0 + x1) >> 1, y = (y0 + y1) >> 1;
      if (!image.eligible(x, y)) continue;
      const local = mean(x, y, outer), center = mean(x, y, r);
      if (sign * (center - local) < threshold * 0.5) continue;
      const cutoff = r ? sign * (0.6 * local + 0.4 * center) : -Infinity;
      const f = outline(mask, p, w, left, right, y0, y1, mean, sign, cutoff);
      if (!f || f.major < lo || (band && f.major === lo) || f.major > hi) continue;
      // If the field selected long transverse strips, bright proposals
      // must satisfy the same geometry as the grouped dark strips.
      if (field?.method === 'strips' &&
          (f.major < 10*px || f.aspect < 1.6 || Math.abs(Math.sin(f.angle-axis)) >= 0.5)) continue;
      if (!evaluate(f, image, mean, sign, axis)) continue;
      candidates.push(f);
      // Limit temporary outlines on dense textures while still examining
      // every part of the photograph, including the last row of objects.
      if (candidates.length >= 8 * MAX_OBJECTS) {
        candidates.sort(strongerFirst);
        candidates.length = 4 * MAX_OBJECTS;
        truncated = true;
      }
    }
    progress(Math.round(10 + 80 * (band+1) / bands));
  }
  const output = rank(withRepetitions(grouped.concat(candidates)), examples, config, image, mean, truncated);
  progress(100);
  return field ? { ...output, method: field.method } : output;
}
