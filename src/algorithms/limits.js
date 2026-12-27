// Conservative working-set ceilings. Never downsample a scientific input silently.
export const MiB = 1024 ** 2;
export const MAX_ZIP_BYTES = 128 * MiB;
export function checkDimensions(width, height, analysis = false) {
  const maxPixels = analysis ? 13_000_000 : 25_000_000;
  if (![width,height].every(n => Number.isSafeInteger(n) && n > 0 && n <= 16384) ||
      width * height > maxPixels) {
    throw new Error(`Image exceeds the working limit (${maxPixels/1e6} MP, 16384 px per edge). Crop or reduce the image first.`);
  }
}
// A crop may be narrower than the 0.1 cm minimum for manual width entry.
export function checkScale(width, scale) {
  if (!Number.isFinite(scale) || scale <= 0 || scale > 4096 ||
      width/scale > 10000.00001)
    throw Error('Check image width and calibration. Maximum width is 10000 cm at up to 4096 px/cm.');
}
