// Rectified, upright images. Pool chromatic evidence along the trunk to
// separate persistent grooves from isolated, often transverse lenticels.
// Never use sample or species names for classification.
import { smoothAndDeislandMask } from '../../src/algorithms/cvUtils.js';
export const COMBINED_TONE = 'Reddish-brown (combined bark)';

export function combinedMasks(cv, { data, width, height }, { pxPerCm, kernelCm = 0.05, analyzeSides }) {
  const size = width * height;
  const px = pxPerCm / 10;
  const channel = new cv.Mat(height, width, cv.CV_8UC1);
  const local = new cv.Mat();
  const temp = new cv.Mat();
  const odd = n => Math.max(1, Math.min(511, Math.round(n / 2) * 2 + 1));
  const result = new cv.Mat();
  try {
    let bright = 0, red = 0, yellow = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i+1], b = data[i+2];
      if (g > 175 && Math.abs(r - b) < 22) bright++;
      if (r - g > 26) red++;
      yellow += g - b;
    }
    const pale = bright > 0.22 * size;
    // Yellow-brown longitudinal stripes with many warm, raised marks.
    const ochre = !pale && yellow > 18 * size && red > 0.07 * size;
    const c = channel.data;
    for (let i = 0; i < size; i++) {
      const r = data[i*4], g = data[i*4+1], b = data[i*4+2];
      const contrast = ochre ? (r-b) + 0.45*(r-g) : (r-g);
      c[i] = Math.max(0, Math.min(255, 64 + 2*contrast));
    }
    const kw = odd(Math.max(px, kernelCm*pxPerCm));
    cv.blur(channel, local, new cv.Size(kw, odd((ochre ? 4.5 : 3.2)*px)));
    cv.threshold(local, temp, 64 + 2 * (ochre ? 43 : pale ? 21 : 18), 255, cv.THRESH_BINARY);
    closeAxial(cv, temp, result, px, ochre ? 2 : 3.5);
    const sides = new Uint8Array(size);
    if (analyzeSides) {
      const bytes = channel.data;
      for (let i = 0; i < size; i++) bytes[i] = data[4*i+1];
      cv.blur(channel, local, new cv.Size(odd(1.3*px), odd(2.4*px)));
      cv.threshold(local, temp, pale ? 151 : 115, 255, cv.THRESH_BINARY_INV);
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
    result.delete();
    throw error;
  } finally {
    channel.delete();
    local.delete();
    temp.delete();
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
