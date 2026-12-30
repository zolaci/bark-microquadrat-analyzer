// One set of extensions for local files, folder batches and the bundled samples.
const formats = {
  png: 'PNG',
  jpg: 'JPEG',
  jpeg: 'JPEG',
  jfif: 'JPEG',
  tif: 'TIFF',
  tiff: 'TIFF',
  bmp: 'BMP',
  webp: 'WebP',
  avif: 'AVIF',
  heic: 'HEIC',
  heif: 'HEIF',
  gif: 'GIF',
};
const mime = {
  'image/x-tiff': 'TIFF',
  'image/x-ms-bmp': 'BMP',
  'image/x-bmp': 'BMP',
  ...Object.fromEntries(Object.entries(formats).map(([ext, name]) => ['image/' + ext, name])),
};
// The MIME wildcard lets phone pickers offer the photo library and camera.
export const imageAccept = ['image/*', ...Object.keys(formats).map((ext) => '.' + ext)].join(',');
export function imageFormat(file) {
  const ext = /\.([^.]+)$/.exec(file.name)?.[1].toLowerCase();
  return mime[file.type] ?? (Object.prototype.hasOwnProperty.call(formats, ext) ? formats[ext] : null);
}
