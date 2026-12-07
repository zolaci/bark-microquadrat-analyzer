/**
 * image/ImageLoader.js — Local image loading and decoding
 *
 * Responsibilities:
 *  - Accept a File object (from <input> or drag-and-drop).
 *  - Validate format (JPEG / PNG only at this stage).
 *  - Decode into an HTMLImageElement and extract metadata.
 *  - Return a structured result to the caller.
 *
 * All operations are local — no data ever leaves the browser.
 *
 * TIFF / BMP support is NOT implemented in this phase.
 * When additional format support is needed, a third-party decoder
 * library (e.g. geotiff.js for TIFF) must be integrated and loaded
 * locally (not via CDN). Document this as a future task.
 *
 * @module image/ImageLoader
 */

/**
 * @typedef {Object} LoadedImage
 * @property {HTMLImageElement} element    - Decoded image element (ready to draw).
 * @property {string}           objectUrl  - Object URL (caller must revoke on unload).
 * @property {ImageInfo}        info       - Extracted metadata.
 */

/**
 * @typedef {Object} ImageInfo
 * @property {string} filename
 * @property {number} width
 * @property {number} height
 * @property {string} format   - 'PNG' | 'JPEG'
 * @property {number} filesize - In bytes
 */

/** MIME types accepted for direct browser decoding */
const ACCEPTED_MIME = new Set(['image/png', 'image/jpeg']);

/** Human-readable format name from MIME type */
const FORMAT_NAMES = {
  'image/png':  'PNG',
  'image/jpeg': 'JPEG',
};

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

  const objectUrl = URL.createObjectURL(file);

  try {
    const element = await _decodeImage(objectUrl);

    /** @type {ImageInfo} */
    const info = {
      filename: file.name,
      width:    element.naturalWidth,
      height:   element.naturalHeight,
      format:   FORMAT_NAMES[file.type] ?? 'Unknown',
      filesize: file.size,
    };

    return { element, objectUrl, info };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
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
  // Some browsers report empty type; fall back to extension check
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return ['png', 'jpg', 'jpeg'].includes(ext);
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
      `Only PNG and JPEG are currently supported.`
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
