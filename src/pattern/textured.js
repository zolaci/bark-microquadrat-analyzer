import { flood, outline, shape } from './detectorShape.js';
import { hull, MAX_OBJECTS, MAX_VERTICES } from './model.js';

// Reuse one summed-area table for colour contrast and dark-pixel density.
// The image stays in working pixel coordinates throughout.
function fieldMean(table, w, h, sample) {
  const pitch = w + 1;
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      const k = y * pitch + x + 1;
      row += sample(x, y, (y*w+x)*4);
      table[k+pitch] = table[k] + row;
    }
  }
  return (x, y, r) => {
    const l = Math.max(0, x-r), t = Math.max(0, y-r);
    const b = Math.min(h, y+r+1), a = Math.min(w, x+r+1);
    return (table[b*pitch+a] - table[b*pitch+l] - table[t*pitch+a] + table[t*pitch+l]) /
      ((a-l) * (b-t));
  };
}

// Reserve a one-pixel sentinel for the flood fill. Snap a component that
// reaches it to the photo edge so it is excluded from whole-shape statistics.
function boundary(f, w, h) {
  if (!f.points.some(([x,y]) => x <= 1 || y <= 1 || x >= w-1 || y >= h-1)) return f;
  const edge = (v, max) => v <= 1 ? 0 : v >= max-1 ? max : v;
  const points = hull(f.points.map(([x,y]) => [edge(x,w), edge(y,h)]));
  const box = shape(points);
  return box ? { ...f, ...box, points } : f;
}

function components({ width: w, height: h }, mask, mean, px, response, warm, peakThreshold) {
  const left = new Int32Array(h), right = new Int32Array(h);
  const list = [];
  for (let p = w+1; p < mask.length-w; p++) {
    if (mask[p] !== 1) continue;
    const { count, y0, y1 } = flood(mask, w, p, 1);
    if (count < Math.max(5, (warm ? 0.55 : 1) * px*px) || count > (warm ? 50 : 1200) * px*px) continue;
    const contour = outline(mask, p, w, left, right, y0, y1, mean, -1, -Infinity);
    if (!contour || contour.solidity < 0.44) continue;
    const f = boundary(contour, w, h);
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
function joinStrips(strips) {
  const result = [];
  for (const f of strips.sort((a,b) => b.major-a.major)) {
    const neighbor = result.find(g => {
      const dx = f.x-g.x, dy = f.y-g.y, c = Math.cos(g.angle), s = Math.sin(g.angle);
      const gap = Math.abs(dx*c+dy*s) - (f.major+g.major)/2;
      const width = Math.min(f.minor,g.minor);
      return Math.abs(Math.sin(f.angle-g.angle)) < 0.3 && Math.abs(dx*s-dy*c) < width*0.65 &&
        gap <= width*0.68 && gap >= -width*0.5;
    });
    if (neighbor) {
      const points = hull([...neighbor.points, ...f.points]);
      const box = shape(points);
      if (box && points.length <= MAX_VERTICES) {
        Object.assign(neighbor, box, { points });
        continue;
      }
    }
    result.push(f);
  }
  return result;
}

export function texturedSearch(image, mean, mask, px, settings) {
  const { width: w, height: h, data } = image;
  // Clean backgrounds with isolated high-contrast shapes benefit from
  // looking for both polarities independently. Probe grain before grouping.
  let grain = 0, samples = 0;
  const step = Math.max(1, Math.floor(Math.sqrt(w*h / 18000)));
  for (let y = 1; y < h-1; y += step) for (let x = 1; x < w-1; x += step) {
    if (data[(y*w+x)*4+3] < 128) continue;
    if (Math.abs(mean(x,y,0) - mean(x,y,1)) >= 8) grain++;
    samples++;
  }
  if (!samples || grain < 0.035 * samples) return null;
  // Use fixed thresholds to sample the background. Relax the
  // component thresholds when looking for weaker colour or shadow.
  const relaxation = Math.max(0, settings.sensitivity - 50) / 50;
  const n = w*h, table = new Float32Array((w+1)*(h+1));
  if (settings.tone === 'both') {
    const colour = fieldMean(table, w, h, (_, __, i) => {
      const r = data[i], g = data[i+1], b = data[i+2];
      return 1.8*(r-g) + 0.4*(r-b) - 0.03*(0.30*r + 0.59*g + 0.11*b);
    });
    const fine = Math.round(0.25*px), wide = Math.round(2*px);
    const warmth = (x,y) => colour(x,y,fine) - colour(x,y,wide);
    let warm = 0;
    for (let y = 1; y < h-1; y++) for (let x = 1; x < w-1; x++) {
      const i = y*w+x, v = data[i*4+3] >= 128 ? warmth(x,y) : 0;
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
  const density = fieldMean(table, w, h, (x, y, i) => {
    const base = mean(x, y, background);
    if (data[i+3] < 128 || base - mean(x,y,0) < Math.max(27, Math.min(45, base*0.39))) return 0;
    dark++;
    return 1;
  });
  if (dark/n < 0.01 || dark/n > 0.17) return null;
  const response = (x,y) => density(x,y,radius);
  for (let y = 1; y < h-1; y++) for (let x = 1; x < w-1; x++) {
    const i = y*w+x;
    mask[i] = data[i*4+3] >= 128 && response(x,y) >= 0.225 ? 1 : 0;
  }
  const features = components(image, mask, mean, px, response, false, 0.36 - 0.09*relaxation);
  const large = features.filter(f => f.major >= 4*px && f.texture >= 14);
  if (large.length < 3 || large.length < features.length * 0.3) return null;
  const tilt = settings.axisDeg * Math.PI / 180;
  const transverse = f => Math.abs(Math.sin(f.angle-tilt)) < 0.5;
  const strips = large.filter(f => f.major >= 10*px && f.aspect >= 1.6 && transverse(f));
  const long = strips.filter(f => f.major >= 18*px && f.aspect >= 3);
  if (long.length >= 3 && strips.length >= large.length * 0.5) {
    return { method: 'strips', features: joinStrips(strips) };
  }
  const across = large.filter(f => transverse(f) && f.aspect >= 1.45).length >= large.length * 0.45;
  for (const f of features) {
    if (f.major < 4*px) f.score -= 0.11;
    if (across && !transverse(f)) f.score -= 0.16;
    if (across && transverse(f)) f.kind = 'lenticel';
  }
  return { method: 'groups', features };
}
