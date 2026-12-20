/**
 * image/ImageLoader.js — Local image loading and decoding (PNG, JPEG, TIFF, BMP)
 *
 * Responsibilities:
 *  - Accept a File object (from <input> or drag-and-drop).
 *  - Validate format (PNG, JPEG, TIFF, BMP).
 *  - Decode locally in the browser:
 *      * PNG / JPEG: native browser Image()
 *      * BMP: native browser Image() with pure-JS BI_RGB fallback
 *      * TIFF: local UTIF decoder (uncompressed, PackBits, LZW, Deflate, JPEG-in-TIFF)
 *  - Return `{ element, objectUrl, info, imageData? }` to the caller.
 *
 * All operations are local — no data ever leaves the browser.
 *
 * @module image/ImageLoader
 */

import UTIF from 'utif';
import { imageDataToHtmlImage } from './imageUtils.js';

/**
 * @typedef {Object} LoadedImage
 * @property {HTMLImageElement} element    - Decoded image element (ready to draw).
 * @property {string}           objectUrl  - Object URL (caller must revoke on unload).
 * @property {ImageInfo}        info       - Extracted metadata.
 * @property {ImageData}        [imageData] - Optional pre-extracted ImageData (for TIFF/BMP).
 */

/**
 * @typedef {Object} ImageInfo
 * @property {string} filename
 * @property {number} width
 * @property {number} height
 * @property {string} format   - 'PNG' | 'JPEG' | 'TIFF' | 'BMP'
 * @property {number} filesize - In bytes
 */

/** MIME types accepted */
const ACCEPTED_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/tiff',
  'image/x-tiff',
  'image/bmp',
  'image/x-ms-bmp',
  'image/x-bmp',
]);

/** Human-readable format name from MIME type */
const FORMAT_NAMES = {
  'image/png':       'PNG',
  'image/jpeg':      'JPEG',
  'image/tiff':      'TIFF',
  'image/x-tiff':    'TIFF',
  'image/bmp':       'BMP',
  'image/x-ms-bmp':  'BMP',
  'image/x-bmp':     'BMP',
};

function _detectFormat(file) {
  if (FORMAT_NAMES[file.type]) return FORMAT_NAMES[file.type];
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'png') return 'PNG';
  if (ext === 'jpg' || ext === 'jpeg') return 'JPEG';
  if (ext === 'tif' || ext === 'tiff') return 'TIFF';
  if (ext === 'bmp') return 'BMP';
  return 'Unknown';
}

/**
 * Decode a TIFF ArrayBuffer into `{ width, height, rgba: Uint8ClampedArray }`.
 * Exported for unit testing in Node.
 *
 * @param {ArrayBuffer} buffer
 * @returns {{ width: number, height: number, rgba: Uint8ClampedArray }}
 */
export function decodeTiffBuffer(buffer) {
  const ifds = UTIF.decode(buffer);
  if (!ifds || ifds.length === 0) {
    throw new Error('No image frames found in TIFF file.');
  }
  const first = ifds[0];
  UTIF.decodeImage(buffer, first);
  const width = first.width;
  const height = first.height;
  if (!width || !height) {
    throw new Error('Invalid TIFF dimensions.');
  }
  const rgbaBytes = UTIF.toRGBA8(first);
  return {
    width,
    height,
    rgba: new Uint8ClampedArray(rgbaBytes.buffer, rgbaBytes.byteOffset, rgbaBytes.byteLength),
  };
}

/**
 * Decode an uncompressed BMP (BI_RGB: 8-bit paletted, 24-bit BGR, 32-bit BGRA)
 * into `{ width, height, rgba: Uint8ClampedArray }`.
 * Exported for unit testing in Node.
 *
 * @param {ArrayBuffer} buffer
 * @returns {{ width: number, height: number, rgba: Uint8ClampedArray }}
 */
export function decodeBmpBuffer(buffer) {
  const view = new DataView(buffer);
  if (buffer.byteLength < 54 || view.getUint8(0) !== 0x42 || view.getUint8(1) !== 0x4D) {
    throw new Error('Invalid BMP signature.');
  }

  const pixelOffset = view.getUint32(10, true);
  const dibSize = view.getUint32(14, true);
  if (dibSize < 40) {
    throw new Error(`Unsupported BMP header size: ${dibSize}`);
  }

  const width = view.getInt32(18, true);
  const rawHeight = view.getInt32(22, true);
  const height = Math.abs(rawHeight);
  const topDown = rawHeight < 0;
  const bpp = view.getUint16(28, true);
  const compression = view.getUint32(30, true);

  if (width <= 0 || height <= 0) {
    throw new Error('Invalid BMP dimensions.');
  }
  if (compression !== 0 && compression !== 3) {
    throw new Error(`Unsupported BMP compression method: ${compression}`);
  }
  if (![8, 24, 32].includes(bpp)) {
    throw new Error(`Unsupported BMP bit depth: ${bpp}-bit`);
  }

  const paletteOffset = 14 + dibSize;
  const colorsUsed = view.getUint32(46, true) || (bpp === 8 ? 256 : 0);

  const rgba = new Uint8ClampedArray(width * height * 4);
  const rowStride = Math.floor((bpp * width + 31) / 32) * 4;

  for (let row = 0; row < height; row++) {
    const srcRow = topDown ? row : (height - 1 - row);
    const rowStart = pixelOffset + srcRow * rowStride;

    for (let col = 0; col < width; col++) {
      const dstIdx = (row * width + col) * 4;
      if (bpp === 24) {
        const p = rowStart + col * 3;
        rgba[dstIdx]     = view.getUint8(p + 2);
        rgba[dstIdx + 1] = view.getUint8(p + 1);
        rgba[dstIdx + 2] = view.getUint8(p);
        rgba[dstIdx + 3] = 255;
      } else if (bpp === 32) {
        const p = rowStart + col * 4;
        rgba[dstIdx]     = view.getUint8(p + 2);
        rgba[dstIdx + 1] = view.getUint8(p + 1);
        rgba[dstIdx + 2] = view.getUint8(p);
        rgba[dstIdx + 3] = 255;
      } else if (bpp === 8) {
        const idx = view.getUint8(rowStart + col);
        const palPos = paletteOffset + (idx < colorsUsed ? idx : 0) * 4;
        rgba[dstIdx]     = view.getUint8(palPos + 2);
        rgba[dstIdx + 1] = view.getUint8(palPos + 1);
        rgba[dstIdx + 2] = view.getUint8(palPos);
        rgba[dstIdx + 3] = 255;
      }
    }
  }

  return { width, height, rgba };
}

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Load and decode a local image file.
 *
 * @param {File} file
 * @returns {Promise<LoadedImage>}
 * @throws {Error} if the format is unsupported or decoding fails.
 */
export async function loadImageFile(file) {
  _validateFile(file);
  const format = _detectFormat(file);

  if (format === 'TIFF') {
    try {
      const buf = await file.arrayBuffer();
      const { width, height, rgba } = decodeTiffBuffer(buf);
      const imageData = new ImageData(rgba, width, height);
      const { element, objectUrl } = await imageDataToHtmlImage(imageData);
      return {
        element,
        objectUrl,
        imageData,
        info: {
          filename: file.name,
          width,
          height,
          format: 'TIFF',
          filesize: file.size,
        },
      };
    } catch (err) {
      throw new Error(`Failed to decode TIFF image "${file.name}": ${err.message}`);
    }
  }

  const objectUrl = URL.createObjectURL(file);

  try {
    const element = await _decodeImage(objectUrl);

    /** @type {ImageInfo} */
    const info = {
      filename: file.name,
      width:    element.naturalWidth,
      height:   element.naturalHeight,
      format,
      filesize: file.size,
    };

    return { element, objectUrl, info };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);

    // Fallback for BMP if browser native decoder rejects it
    if (format === 'BMP') {
      try {
        const buf = await file.arrayBuffer();
        const { width, height, rgba } = decodeBmpBuffer(buf);
        const imageData = new ImageData(rgba, width, height);
        const converted = await imageDataToHtmlImage(imageData);
        return {
          element: converted.element,
          objectUrl: converted.objectUrl,
          imageData,
          info: {
            filename: file.name,
            width,
            height,
            format: 'BMP',
            filesize: file.size,
          },
        };
      } catch (bmpErr) {
        throw new Error(`Failed to decode BMP image "${file.name}": ${bmpErr.message}`);
      }
    }

    throw new Error(`Failed to decode image "${file.name}": ${err.message}`);
  }
}

/**
 * Returns true if the given File can be loaded by this module.
 *
 * @param {File} file
 * @returns {boolean}
 */
export function isSupportedFormat(file) {
  if (ACCEPTED_MIME.has(file.type)) return true;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return ['png', 'jpg', 'jpeg', 'tif', 'tiff', 'bmp'].includes(ext);
}

/**
 * Format a byte count as a human-readable string.
 *
 * @param {number} bytes
 * @returns {string}
 */
export function formatFileSize(bytes) {
  if (bytes < 1024)        return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Internal helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * @param {File} file
 * @throws {Error}
 */
function _validateFile(file) {
  if (!isSupportedFormat(file)) {
    throw new Error(
      `Unsupported format: "${file.type || file.name}". ` +
      `Supported formats: PNG, JPEG, TIFF, BMP.`
    );
  }
}

/**
 * Decode an object URL into an HTMLImageElement.
 *
 * @param {string} src
 * @returns {Promise<HTMLImageElement>}
 */
function _decodeImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload  = () => resolve(img);
    img.onerror = () => reject(new Error('Browser could not decode the image.'));
    img.src = src;
  });
}
