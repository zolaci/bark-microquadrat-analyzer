// Rectified, upright images. Pool chromatic evidence along the trunk to
// separate persistent grooves from isolated, often transverse lenticels.
// Never use sample or species names for classification.
import { smoothAndDeislandMask } from '../../src/algorithms/cvUtils.js';

// Relative to the 16 × 6 mm neighbourhood for cracks. Side analysis
// also needs a reference that extends beyond a broad shaded flank.
const DARK_RATIO = 0.50;
const SIDE_RATIO = 0.80;

// Use the nearest-rank 90th percentile of smoothed green. A few
// specular highlights cannot set the reference, unlike a maximum.
function brightReference(levels) {
  const histogram = new Uint32Array(256);
  for (let i = 0; i < levels.length; i++) histogram[levels[i]]++;
  let rank = Math.ceil(0.9 * levels.length);
  for (let i = 0; i < histogram.length; i++) {
    rank -= histogram[i];
    if (rank <= 0) return i;
  }
  return 0;
}

// Compare transitions at a fixed physical offset, using the same sample
// size for both axes. Reject uniform casts, spots and transverse strips.
function longitudinal(mask, width, height, px) {
  const d = Math.max(1, Math.round(3 * px));
  if (d >= width || d >= height) return false;
  let across = 0, along = 0, warm = 0;
  for (let y = 0; y < height - d; y++) {
    for (let i = y * width, end = i + width - d; i < end; i++) {
      if (mask[i]) warm++;
      if (mask[i] !== mask[i+d]) across++;
      if (mask[i] !== mask[i+d*width]) along++;
    }
  }
  const n = (height-d) * (width-d);
  return warm >= .02*n && warm <= .70*n && across > .025*n && across > 1.3*along;
}

// For Mixed, retain separate dark troughs with sustained contrast on
// both flanks. A dark wall touching a warm groove stays eligible as a side.
function addDarkTroughs(mask, green, dark, width, height, px) {
  dark.fill(0);
  const d = Math.max(1, Math.round(2 * px));
  for (let y = 0; y < height; y++) {
    let warm = 0;
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const i = row + x;
      if (mask[i]) warm++;
      if (x > 2*d && mask[i-2*d-1]) warm--;
      if (x < 2*d || warm) continue;
      const centre = green[i-d];
      if (centre < 80 && Math.min(green[i-2*d], green[i]) >= centre+30) dark[i-d] = 255;
    }
  }
}

export function combinedMasks(cv, { data, width, height }, { pxPerCm, kernelCm = 0.05, analyzeSides }, mixed) {
  const size = width * height;
  const px = pxPerCm / 10;
  let bright = 0, red = 0, yellow = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i+1], b = data[i+2];
    if (g > 175 && Math.abs(r - b) < 22) bright++;
    if (r - g > 26) red++;
    yellow += g - b;
  }
  if (red < 0.025 * size) return null;
  const pale = bright > 0.22 * size;
  const ochre = !pale && yellow > 18 * size && red > 0.05 * size;
  const odd = n => Math.max(1, Math.min(511, Math.round(n / 2) * 2 + 1));
  const channel = new cv.Mat(height, width, cv.CV_8UC1);
  const local = new cv.Mat();
  const temp = new cv.Mat();
  let context, result;
  try {
    const c = channel.data;
    for (let i = 0; i < size; i++) {
      const r = data[i*4], g = data[i*4+1], b = data[i*4+2];
      const contrast = ochre ? (r-b) + 0.45*(r-g) : (r-g);
      c[i] = Math.max(0, Math.min(255, 64 + 2*contrast));
    }
    const kw = odd(Math.max(px, kernelCm*pxPerCm));
    cv.blur(channel, local, new cv.Size(kw, odd((ochre ? 4.5 : 3.2)*px)));
    cv.threshold(local, temp, 64 + 2 * (ochre ? 43 : pale ? 21 : 18), 255, cv.THRESH_BINARY);
    if (!longitudinal(temp.data, width, height, px)) return null;
    result = new cv.Mat();
    closeAxial(cv, temp, result, px, ochre ? 2 : 3.5);
    const sides = new Uint8Array(size);
    if (analyzeSides || mixed) {
      const bytes = channel.data;
      for (let i = 0; i < size; i++) bytes[i] = data[4*i+1];
    }
    // A fixed darkness threshold alone can turn an underexposed ridge
    // almost entirely into a side. Estimate the local illumination in mm.
    // Pale and ochre bark have their own colour and side rules.
    if (!pale && !ochre && (mixed || analyzeSides)) {
      context = new cv.Mat();
      cv.blur(channel, context, new cv.Size(odd(16*px), odd(6*px)));
    }
    if (mixed) {
      cv.blur(channel, local, new cv.Size(odd(.6*px), odd(6*px)));
      addDarkTroughs(result.data, local.data, temp.data, width, height, px);
      if (context) {
        // Short, oblique or transverse dark cracks can vanish in the 6 mm
        // longitudinal mean. Recover only strong local depressions.
        cv.blur(channel, local, new cv.Size(odd(.6*px), odd(.6*px)));
        const centre = local.data, surround = context.data, dark = temp.data;
        for (let i=0; i<size; i++) {
          if (centre[i] < 80 && centre[i] < DARK_RATIO * surround[i]) dark[i] = 255;
        }
      }
      cv.bitwise_or(result, temp, result);
    }
    if (analyzeSides) {
      cv.blur(channel, local, new cv.Size(odd(1.3*px), odd(2.4*px)));
      cv.threshold(local, temp, pale ? 151 : 115, 255, cv.THRESH_BINARY_INV);
      if (context) {
        const centre = local.data, surround = context.data, candidate = temp.data;
        // A broad side can fill the entire local window. Compare it
        // with sustained bright surfaces too, retaining the absolute cap.
        const bright = brightReference(centre);
        for (let i=0; i<size; i++) {
          if (centre[i] >= SIDE_RATIO * Math.max(surround[i], bright)) candidate[i] = 0;
        }
      }
      // A dark isolated lenticel is not a continuous ridgeside.
      const surface = smoothAndDeislandMask(cv, temp, 21*px*px, odd(2*px));
      try {
        sides.set(surface.data);
      } finally {
        surface.delete();
      }
    }
    return { fusedMat: result, sides };
  } catch (error) {
    result?.delete();
    throw error;
  } finally {
    context?.delete();
    channel.delete();
    local.delete();
    temp.delete();
  }
}

// On a warm background the absolute Light thresholds can select almost
// everything, while dim, fine pale streaks can fail them entirely. Only
// replace these degenerate masks if the contrast is clearly longitudinal.
export function recoverLightBands(cv, bgr, mask, pxPerCm) {
  const { rows, cols } = bgr;
  const coverage = cv.countNonZero(mask) / (rows * cols);
  if (coverage >= .01 && coverage <= .80) return;
  const px = pxPerCm / 10;
  const odd = mm => Math.max(1, Math.min(511, Math.round(mm * px) | 1));
  const green = new cv.Mat(rows, cols, cv.CV_8UC1);
  const local = new cv.Mat(), background = new cv.Mat();
  try {
    const source = bgr.data, channel = green.data;
    for (let i = 0; i < channel.length; i++) channel[i] = source[3*i+1];
    cv.blur(green, local, new cv.Size(odd(.45), odd(1.8)));
    cv.blur(green, background, new cv.Size(odd(6), odd(1.8)));
    const centre = local.data, surround = background.data, band = green.data;
    const contrast = coverage < .01 ? 10 : 20;
    for (let i = 0; i < band.length; i++) {
      band[i] = centre[i] > surround[i] + contrast ? 255 : 0;
    }
    if (longitudinal(band, cols, rows, px)) mask.data.set(band);
  } finally {
    green.delete();
    local.delete();
    background.delete();
  }
}

export function closeAxial(cv, input, output, px, lengthMm) {
  const length = Math.max(3, Math.min(511, 2 * Math.round(lengthMm * px / 2) + 1));
  const kernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(1, length));
  try {
    cv.morphologyEx(input, output, cv.MORPH_CLOSE, kernel);
  } finally {
    kernel.delete();
  }
}

// Standard Mixed path for bark without consistent longitudinal colour bands.
// Restrict the original union to locally dark troughs or strong red evidence.
// Use a wider neighbourhood across the trunk than along it so a change in
// lighting from the top to the bottom does not look like a vertical groove.
export function refineMixed(cv, bgr, fused, warm, pxPerCm) {
  const size = cm => Math.min(511, Math.max(1, Math.round(pxPerCm * cm) | 1));
  const green = new cv.Mat(bgr.rows, bgr.cols, cv.CV_8UC1);
  const local = new cv.Mat(), background = new cv.Mat();
  try {
    const pixels = bgr.data, channel = green.data;
    let sum = 0;
    for (let i = 0; i < channel.length; i++) {
      channel[i] = pixels[3*i+1];
      sum += channel[i];
    }
    cv.blur(green, local, new cv.Size(size(.06), size(.06)));
    cv.blur(green, background, new cv.Size(size(1.2), size(.4)));
    // Reacquire the WASM views after the blurs. Reuse the channel for support.
    const centre = local.data, surround = background.data, support = green.data;
    const floor = .45 * sum / centre.length;
    const candidates = fused.data, reddish = warm.data, source = bgr.data;
    for (let i = 0; i < centre.length; i++) {
      const trough = centre[i] <= Math.max(floor, .77 * surround[i]);
      const r = source[3*i+2], g = source[3*i+1];
      const strongRed = reddish[i] && r - g >= Math.max(18, .30 * g);
      support[i] = trough || strongRed ? candidates[i] : 0;
      // Preserve the bright ridge boundary even across a short gap.
      if (!support[i] && centre[i] > .82 * surround[i]) candidates[i] = 0;
    }
    // A short interruption along a groove may be a reflection. Only
    // reconnect pixels that also passed the original colour tests.
    closeAxial(cv, green, local, pxPerCm / 10, 1.5);
    cv.bitwise_and(fused, local, fused);
  } finally {
    green.delete();
    local.delete();
    background.delete();
  }
}
