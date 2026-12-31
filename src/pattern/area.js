// The 4/a mask is in native photo pixels. Points use the same half-open
// coordinates as the counting frame. Fractional insets include a mask cell
// when its centre lies inside the frame.
const limit = edge => Math.ceil(edge - 0.5);

// Use one conversion for the outline, inclusion tests and denominator.
// A margin landing on a pixel centre must not lose a row to round-off.
export function marginPixels(mm, pxPerCm) {
  const pixels = mm * pxPerCm / 10;
  const half = Math.round(pixels * 2) / 2;
  return Math.abs(pixels - half) <= 4 * Number.EPSILON * pixels ? half : pixels;
}

export function inSamplingMask(mask, x, y) {
  return !!mask && x >= 0 && y >= 0 && x < mask.width && y < mask.height &&
    !!mask.data[Math.floor(y) * mask.width + Math.floor(x)];
}

const counts = new WeakMap();
export function samplingPixels(mask, margin) {
  const { data, width, height } = mask;
  const previous = counts.get(mask);
  if (previous?.margin === margin && previous.data === data) return previous.count;
  let count = 0;
  const lo = limit(margin), right = limit(width - margin), bottom = limit(height - margin);
  for (let y = lo; y < bottom; y++) {
    for (let i = y * width + lo, end = y * width + right; i < end; i++) {
      if (data[i]) count++;
    }
  }
  counts.set(mask, { margin, count, data });
  return count;
}

export function validSamplingMask(mask, width, height, margin = 0) {
  return !!mask && mask.width === width && mask.height === height &&
    (mask.data instanceof Uint8Array || mask.data instanceof Uint8ClampedArray) &&
    mask.data.length === width * height && margin >= 0 && samplingPixels(mask, margin) > 0;
}

// The detector, editor and measurements must all use the same classification.
export const restricted = area => area === 'ridge' || area === 'fissure';
export function samplingMask(analysis, area) {
  return restricted(area) ? analysis?.[area + 'Mask'] : null;
}

export function areaAvailable({ analysis, imageInfo, pxPerCm }, settings) {
  return !!imageInfo && pxPerCm > 0 && validSamplingMask(samplingMask(analysis, settings?.area ?? 'ridge'), imageInfo.width, imageInfo.height,
    marginPixels(settings?.marginMm ?? 0, pxPerCm));
}

// Rasterise the union in the same sampling grid as the selected class.
// One bit per image pixel avoids counting overlapping footprints twice.
// Test for a clipped feature before applying the optional counting inset.
export function maskedFootprints(mask, margin, outlines) {
  const { width, height, data } = mask;
  const lo = limit(margin), right = limit(width - margin), bottom = limit(height - margin);
  const seen = new Uint32Array(Math.ceil(data.length / 32));
  const clipped = new Set();
  let covered = 0, work = 0;
  const crossings = [];
  for (const { points } of outlines) {
    let y0 = height, y1 = 0;
    for (const [, y] of points) {
      y0 = Math.min(y0, limit(y));
      y1 = Math.max(y1, limit(y));
    }
    for (let y = y0; y < y1; y++) {
      crossings.length = 0;
      const row = y + 0.5;
      let [x0, v0] = points.at(-1);
      for (const [x, v] of points) {
        if ((v0 > row) !== (v > row)) crossings.push(limit(x0 + (x-x0) * (row-v0) / (v-v0)));
        x0 = x;
        v0 = v;
      }
      crossings.sort((a,b) => a-b);
      work += points.length;
      for (let i = 0; i < crossings.length; i += 2) {
        const a = Math.max(0, crossings[i]), b = Math.min(width, crossings[i+1]);
        work += b - a;
        // Bound imported sessions with many large overlapping outlines.
        // Partial coverage or a partial shape sample would be misleading.
        if (work > 40_000_000) return { covered: null, clipped: new Set(outlines.map(o => o.points)) };
        for (let x = a, p = y * width + a; x < b; x++, p++) {
          if (!data[p] || !data[p-width] || !data[p+width] || !x || x === width-1 || !data[p-1] || !data[p+1])
            clipped.add(points);
          if (!data[p] || y < lo || y >= bottom || x < lo || x >= right) continue;
          const word = p >>> 5, bit = 1 << (p & 31);
          if (!(seen[word] & bit)) {
            seen[word] |= bit;
            covered++;
          }
        }
      }
    }
  }
  return { covered, clipped };
}
