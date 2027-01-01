import { flood, outline, shape } from './detectorShape.js';
import { hull, MAX_OBJECTS, MAX_VERTICES } from './model.js';
import { fieldMean } from './summed.js';

// Reserve a one-pixel sentinel for the flood fill. Snap a component that
// reaches it to the photo edge so it is excluded from whole-shape statistics.
function boundary(f, w, h) {
  if (!f.points.some(([x,y]) => x <= 1 || y <= 1 || x >= w-1 || y >= h-1)) return f;
  const edge = (v, max) => v <= 1 ? 0 : v >= max-1 ? max : v;
  const points = hull(f.points.map(([x,y]) => [edge(x,w), edge(y,h)]));
  const box = shape(points);
  return box ? { ...f, ...box, points } : f;
}

// Density and box means locate a mark but round off its tips. Refit the
// connected support at native contrast only when both sides agree on a
// distinct core. Reject fragmented cores and large shifts in the centroid.
function recoverCore(f, w, left, right, y0, y1, mean, sign, image) {
  const { x, y, angle, minor } = f;
  if (minor < 5 || f.aspect < 1.25 || !image.eligible(x,y)) return f;
  const r = Math.max(1, Math.floor(minor / 7));
  const centre = mean(Math.floor(x), Math.floor(y), r);
  let contrast = Infinity;
  for (const d of [-0.9*minor, 0.9*minor]) {
    const i = Math.floor(x - d*Math.sin(angle)), j = Math.floor(y + d*Math.cos(angle));
    if (!image.eligible(i,j)) return f;
    contrast = Math.min(contrast, sign * (centre - mean(i,j,r)));
  }
  if (contrast < 34) return f;
  // Include sharp tips just beyond the smoothed component. Only follow
  // neighbours connected to the thresholded core, within a bounded pad.
  const pad = Math.min(6, Math.ceil(minor * 0.25));
  const x0 = Math.floor(Math.min(...f.points.map(p => p[0]))) - pad;
  const x1 = Math.ceil(Math.max(...f.points.map(p => p[0]))) + pad;
  const top = y0-pad, bottom = y1+pad;
  if (x0 <= 0 || top <= 0 || x1 >= w-1 || bottom >= image.height-1) return f;
  const pitch = x1-x0+3;
  const size = pitch*(bottom-top+3);
  if (size > 65536) return f;
  const local = new Int32Array(size);
  const cutoff = sign*centre - contrast*0.52;
  for (let j=top; j<=bottom; j++) for (let i=x0; i<=x1; i++)
    if (image.included(j*w+i) && sign*mean(i,j,0) >= cutoff) local[(j-top+1)*pitch+i-x0+1] = 1;
  const start = (Math.floor(y)-top+1)*pitch+Math.floor(x)-x0+1;
  if (!local[start]) return f;
  const bounds = flood(local,pitch,start,1);
  if (bounds.x0===1 || bounds.x1===pitch-2 || bounds.y0===1 || bounds.y1===bottom-top+1) return f;
  const core = outline(local,start,pitch,left,right,bounds.y0,bounds.y1,
    (i,j) => mean(i+x0-1,j+top-1,0),sign,-Infinity);
  if (core) {
    for (const p of core.points) { p[0]+=x0-1; p[1]+=top-1; }
    Object.assign(core, shape(core.points));
  }
  if (!core || core.solidity < 0.8 || core.area < 0.33*f.area ||
      Math.hypot(core.x-x, core.y-y) > minor*0.18) return f;
  core.texture = f.texture; // the field classifier needs the original neighbourhood
  return core;
}

function components(image, mask, mean, px, response, warm, peakThreshold) {
  const { width: w, height: h, eligible } = image;
  const left = new Int32Array(h), right = new Int32Array(h);
  const list = [];
  for (let p = w+1; p < mask.length-w; p++) {
    if (mask[p] !== 1) continue;
    const { count, y0, y1 } = flood(mask, w, p, 1);
    if (count < Math.max(5, (warm ? 0.55 : 1) * px*px) || count > (warm ? 50 : 1200) * px*px) continue;
    const contour = outline(mask, p, w, left, right, y0, y1, mean, -1, -Infinity);
    if (!contour || contour.solidity < 0.44) continue;
    const f = boundary(warm ? contour : recoverCore(contour, w, left, right, y0, y1, mean, -1, image), w, h);
    if (!eligible(f.x, f.y)) continue;
    if (warm ? f.major < 1.2*px || f.major > 16*px || f.minor < 0.4*px || f.aspect > 10 :
      f.major < 1.6*px || f.minor < 0.75*px || f.minor > 16*px) continue;
    let peak = 0, sum = 0;
    for (let i = p; i > 0; i = -mask[i]) {
      const v = response(i%w, Math.floor(i/w));
      peak = Math.max(peak, v);
      sum += v;
    }
    const average = sum / count;
    if (peak < peakThreshold) continue;
    f.score = warm ? 0.45 + Math.min(0.30, peak/100) + 0.10*f.solidity + Math.min(0.10, f.texture/250)
      : 0.24 + 0.48*average + 0.22*peak + 0.14*f.solidity;
    f.sign = warm ? 2 : -1;
    f.level = mean(Math.floor(f.x), Math.floor(f.y), 1);
    f.contrast = average * (warm ? 1 : 100);
    f.kind = f.aspect >= 1.45 || f.fill <= 0.67 ? 'lenticel' : 'unknown';
    list.push(f);
    if (list.length > MAX_OBJECTS * 4) return [];
  }
  return list;
}

// Broken texture can interrupt a strip. Only bridge short end-to-end gaps
// on a surface with several long aligned marks. Never join parallel rows.
function joinStrips(strips, image) {
  function connected(a, b) {
    if (!image.support) return true;
    const n = Math.ceil(Math.hypot(a.x-b.x, a.y-b.y));
    for (let i = 1; i < n; i++) {
      if (!image.eligible(a.x + (b.x-a.x)*i/n, a.y + (b.y-a.y)*i/n)) return false;
    }
    return true;
  }
  const result = [];
  for (const f of strips.sort((a,b) => b.major-a.major)) {
    const neighbor = result.find(g => {
      const dx = f.x-g.x, dy = f.y-g.y, c = Math.cos(g.angle), s = Math.sin(g.angle);
      const gap = Math.abs(dx*c+dy*s) - (f.major+g.major)/2;
      const width = Math.min(f.minor,g.minor);
      return Math.abs(Math.sin(f.angle-g.angle)) < 0.3 && Math.abs(dx*s-dy*c) < width*0.65 &&
        gap <= width*0.68 && gap >= -width*0.5 && connected(f, g);
    });
    if (neighbor) {
      const points = hull([...neighbor.points, ...f.points]);
      const box = shape(points);
      if (box && image.eligible(box.x, box.y) && points.length <= MAX_VERTICES) {
        Object.assign(neighbor, box, { points });
        continue;
      }
    }
    result.push(f);
  }
  return result;
}

function hasGrain({ width: w, height: h, included }, mean) {
  // Clean backgrounds with isolated high-contrast shapes benefit from
  // looking for both polarities independently. Probe grain before grouping.
  let grain = 0, samples = 0;
  const step = Math.max(1, Math.floor(Math.sqrt(w*h / 18000)));
  for (let y = 1; y < h-1; y += step) for (let x = 1; x < w-1; x += step) {
    if (!included(y*w+x)) continue;
    if (Math.abs(mean(x,y,0) - mean(x,y,1)) >= 8) grain++;
    samples++;
  }
  return samples > 0 && grain >= 0.035 * samples;
}

export function texturedSearch(image, mean, mask, px, settings) {
  const { width: w, height: h, data, included, sizePx: n } = image;
  if (!hasGrain(image, mean)) return null;
  // Use fixed thresholds to sample the background. Relax the
  // component thresholds when looking for weaker colour or shadow.
  const relaxation = Math.max(0, settings.sensitivity - 50) / 50;
  // Reuse a single table for both colour contrast and dark-pixel density.
  const table = new Float32Array((w+1)*(h+1));
  if (settings.tone === 'both') {
    const colour = fieldMean(table, image, (_, __, i) => {
      const r = data[i], g = data[i+1], b = data[i+2];
      return 1.8*(r-g) + 0.4*(r-b) - 0.03*(0.30*r + 0.59*g + 0.11*b);
    });
    const fine = Math.round(0.25*px), wide = Math.round(2*px);
    const warmth = (x,y) => colour(x,y,fine) - colour(x,y,wide);
    let warm = 0;
    for (let y = 1; y < h-1; y++) for (let x = 1; x < w-1; x++) {
      const i = y*w+x, v = included(i) ? warmth(x,y) : 0;
      if (v >= 14) warm++;
      mask[i] = v >= 10.5 - 2*relaxation ? 1 : 0;
    }
    if (warm/n >= 0.045 && warm/n <= 0.22) {
      const features = components(image, mask, mean, px, warmth, true, 14 - 3*relaxation);
      if (features.length >= 12) return { method: 'warm', features };
    }
  }

  // Group a rough mark by the local fraction of deeply shaded pixels.
  // An isolated bright flake or crack inside the mark need not split it.
  const background = Math.round(6*px), radius = Math.max(2, Math.round(0.76*px));
  let dark = 0;
  const density = fieldMean(table, image, (x, y, i) => {
    const base = mean(x, y, background);
    if (data[i+3] < 128 || base - mean(x,y,0) < Math.max(27, Math.min(45, base*0.39))) return 0;
    dark++;
    return 1;
  });
  if (dark/n < 0.01 || dark/n > 0.17) return null;
  const response = (x,y) => density(x,y,radius);
  for (let y = 1; y < h-1; y++) for (let x = 1; x < w-1; x++) {
    const i = y*w+x;
    mask[i] = included(i) && response(x,y) >= 0.225 ? 1 : 0;
  }
  const features = components(image, mask, mean, px, response, false, 0.36 - 0.09*relaxation);
  const large = features.filter(f => f.major >= 4*px && f.texture >= 14);
  if (large.length < 3 || large.length < features.length * 0.3) return null;
  const tilt = settings.axisDeg * Math.PI / 180;
  const transverse = f => Math.abs(Math.sin(f.angle-tilt)) < 0.5;
  const strips = large.filter(f => f.major >= 10*px && f.aspect >= 1.6 && transverse(f));
  const long = strips.filter(f => f.major >= 18*px && f.aspect >= 3);
  if (long.length >= 3 && strips.length >= large.length * 0.5) {
    return { method: 'strips', features: joinStrips(strips, image) };
  }
  const across = large.filter(f => transverse(f) && f.aspect >= 1.45).length >= large.length * 0.45;
  for (const f of features) {
    if (f.major < 4*px) f.score -= 0.11;
    if (across && !transverse(f)) f.score -= 0.16;
    if (across && transverse(f)) f.kind = 'lenticel';
  }
  return { method: 'groups', features };
}

// A large dark lenticel can fill its local window. On a fairly even
// pale background estimate contrast from the two populations instead.
// Limit this to explicit dark searches on the whole microquadrat.
function darkStripReference(image, mean, fine) {
  const { width, height, included } = image;
  const step = Math.max(1, Math.floor(Math.sqrt(width * height / 18000)));
  const levels = [];
  for (let y = 0; y < height; y += step) for (let x = 0; x < width; x += step) {
    if (included(y*width+x)) levels.push(mean(x,y,fine));
  }
  if (levels.length < 100) return null;
  levels.sort((a,b) => a-b);
  const decile = n => levels[Math.floor(n * levels.length / 10)];
  const background = decile(5), gap = background - decile(1);
  if (gap < 60 || gap < 3 * (decile(9) - background)) return null;
  return { background, gap };
}

// In combined bark the strongest contrast often belongs to an axial crack.
// Seek compact warm islands or contrast sustained across the trunk instead.
// All box means and all centres are restricted to the requested 4/a class.
// A flat shoulder of a bright bar can look like a dark bar (and vice
// versa) against the broad local average. Require contrast on both
// sides of the short axis instead of merging nearby parallel objects.
function supportedBar(f, image, mean) {
  const c = Math.cos(f.angle), s = Math.sin(f.angle);
  const offset = Math.max(2, f.minor * 0.88);
  const radius = Math.floor(f.minor / 7);
  const sums = [0, 0], counts = [0, 0];
  for (const u of [-0.22, 0, 0.22]) {
    const x = f.x + u*f.major*c, y = f.y + u*f.major*s;
    if (!image.eligible(x, y)) continue;
    const level = mean(Math.floor(x), Math.floor(y), radius);
    for (let j = 0; j < 2; j++) {
      const v = j ? offset : -offset;
      const i = Math.floor(x - v*s), k = Math.floor(y + v*c);
      if (!image.eligible(i, k)) continue;
      sums[j] += f.sign * (level - mean(i, k, radius));
      counts[j]++;
    }
  }
  return sums.every((sum, j) => !counts[j] || sum >= counts[j] * 4);
}

export function lenticelSearch(image, mean, mask, px, settings) {
  if (settings.target === 'acrossLenticel' && settings.tone === 'both') {
    // Reuse the scratch mask. Never join fragments of opposite sign.
    const dark = lenticelSearch(image, mean, mask, px, { ...settings, tone: 'dark' });
    const light = lenticelSearch(image, mean, mask, px, { ...settings, tone: 'light' });
    return dark.concat(light);
  }
  const { width: w, height: h, data, included, eligible } = image;
  const warm = settings.target === 'warmLenticel';
  const axis = settings.axisDeg * Math.PI / 180;
  const fine = Math.max(1, Math.round(0.22 * px)), wide = Math.max(2, Math.round(2.4 * px));
  const dark = !warm && settings.tone === 'dark' && !image.restricted
    ? darkStripReference(image, mean, fine) : null;
  const channel = warm ? fieldMean(new Float32Array((w+1)*(h+1)), image, (_, __, i) =>
    data[i] - data[i+1] + 0.24*(data[i] - data[i+2])) : mean;
  const threshold = (warm ? 12 : 14) * (1.5 - settings.sensitivity / 100);
  const radius = dark ? Math.max(1, Math.round(0.4 * px)) : fine;
  // A wide, low-contrast bar can fill most of the background window.
  // Its tips then pass the threshold while its interior disappears.
  // On smooth cores, compare against both sides across the short axis.
  // A real break in the bar has no such support.
  const smooth = !warm && !dark && !hasGrain(image, mean);
  const dx = Math.round(wide*Math.sin(axis)), dy = Math.round(wide*Math.cos(axis));
  const response = (x,y) => {
    const local = channel(x,y,radius);
    if (warm) return Math.min(local-22, (local-channel(x,y,wide))*1.6);
    // At sensitivity 50 require two thirds of the dark-to-background gap.
    if (dark) return (dark.background - local) * 21 / dark.gap;
    const diff = local - channel(x,y,wide);
    const sign = settings.tone === 'light' ? 1 : -1;
    const strength = sign*diff;
    if (!smooth || strength >= threshold || strength < threshold/4 ||
        Math.abs(mean(x,y,0)-local) > 2 || !eligible(x-dx,y+dy) || !eligible(x+dx,y-dy)) return strength;
    const support = Math.min(sign*(local-mean(x-dx,y+dy,fine)), sign*(local-mean(x+dx,y-dy,fine)));
    return support >= threshold && support <= 2.5*threshold ? support : strength;
  };
  for (let y = 1; y < h-1; y++) for (let x = 1; x < w-1; x++) {
    const i = y*w+x;
    mask[i] = included(i) && response(x,y) >= threshold ? 1 : 0;
  }
  const features = [];
  const left = new Int32Array(h), right = new Int32Array(h);
  for (let p = w+1; p < mask.length-w; p++) {
    if (mask[p] !== 1) continue;
    const { count, y0, y1 } = flood(mask, w, p, 1);
    if (count < Math.max(6, px*px*(warm ? 0.24 : 0.55)) || count > (dark ? 250 : 110)*px*px) continue;
    const contour = outline(mask, p, w, left, right, y0, y1, mean, -1, -Infinity);
    if (!contour || contour.solidity < 0.37) continue;
    const sign = settings.tone === 'light' ? 1 : -1;
    const f = boundary(warm ? contour : recoverCore(contour, w, left, right, y0, y1, mean, sign, image), w, h);
    if (!eligible(f.x,f.y) || f.minor < 0.32*px || f.minor > (dark ? 9 : 5.5)*px || f.aspect > 18) continue;
    const across = Math.abs(Math.sin(f.angle - axis)) <= 0.50;
    // Keep an eligible transverse component when refitting its pixel
    // corners moves the measured aspect just under the search threshold.
    const elongated = f.aspect >= 1.5 || (contour.aspect >= 1.5 && f.major+1 >= 1.5*f.minor);
    if (warm ? (!across && f.aspect > 1.8) : (!across || !elongated || f.major < 2.4*px)) continue;
    let sum = 0;
    for (let i = p; i > 0; i = -mask[i]) sum += response(i%w, Math.floor(i/w));
    f.sign = warm ? 2 : settings.tone === 'light' ? 1 : -1;
    if (!warm && !dark && !supportedBar(f, image, mean)) continue;
    f.contrast = sum / count;
    f.level = mean(Math.floor(f.x), Math.floor(f.y), 1);
    f.score = 0.30 + Math.min(0.36, f.contrast / 85) + 0.16*f.solidity + (across ? 0.12 : 0.04);
    f.kind = 'lenticel';
    features.push(f);
    if (features.length >= 4 * MAX_OBJECTS) break;
  }
  // The global threshold and smooth-field search already include the core.
  // Only bridge broken texture. Smooth gaps separate neighbouring marks.
  return warm || dark || smooth ? features : joinStrips(features, image);
}
