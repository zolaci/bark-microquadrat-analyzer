/**
 * algorithms/thinning.js — Zhang-Suen morphological thinning
 *
 * COMPATIBILITY NOTE vs Python v37:
 *   Python v37 (`_execute_fissure_detection`, lines 3053–3057) executes:
 *     try:
 *       thin = cv2.ximgproc.thinning(vis_skeleton)
 *     except AttributeError:
 *       thin = vis_skeleton.copy()
 *
 *   When `opencv-contrib-python` is installed (the standard desktop setup),
 *   `cv2.ximgproc.thinning` runs `THINNING_ZHANGSUEN`. Standard OpenCV.js WASM
 *   builds omit the `ximgproc` contrib module (`cv.ximgproc === undefined`).
 *
 *   Instead of silently falling back to an un-thinned thick skeleton (which
 *   causes every interior pixel of a >=2px skeleton line to have >=3 neighbors
 *   and inflates V-index), this module implements Zhang-Suen thinning directly
 *   in JS to reproduce `cv2.ximgproc.thinning(..., THINNING_ZHANGSUEN)`.
 *   This replacement is explicitly documented and separately unit-tested against
 *   Python `cv2.ximgproc.thinning`.
 *
 * @module algorithms/thinning
 */

/**
 * Perform Zhang-Suen morphological thinning on a binary Uint8Array image.
 * Foreground pixels are non-zero (>0, normalized to 1 internally, output 0/255).
 *
 * Neighbor indexing around pixel (x, y):
 *   p9 p2 p3
 *   p8 p1 p4
 *   p7 p6 p5
 *
 * @param {Uint8Array} binaryData - Row-major width*height image
 * @param {number} width
 * @param {number} height
 * @returns {Uint8Array} Thinned binary mask (0 or 255)
 */
export function thinningZhangSuen(binaryData, width, height) {
  const total = width * height;
  const img = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    img[i] = binaryData[i] > 0 ? 1 : 0;
  }

  if (width < 3 || height < 3) {
    const outSmall = new Uint8Array(total);
    for (let i = 0; i < total; i++) outSmall[i] = img[i] ? 255 : 0;
    return outSmall;
  }

  // Matches OpenCV ximgproc thinningIteration(img, 0/1)
  const toClear = [];
  let changed = true;

  while (changed) {
    changed = false;

    for (let iter = 0; iter <= 1; iter++) {
      toClear.length = 0;

      for (let y = 1; y < height - 1; y++) {
        const rowPrev = (y - 1) * width;
        const rowCurr = y * width;
        const rowNext = (y + 1) * width;

        for (let x = 1; x < width - 1; x++) {
          if (img[rowCurr + x] === 0) continue;

          const p2 = img[rowPrev + x];
          const p3 = img[rowPrev + x + 1];
          const p4 = img[rowCurr + x + 1];
          const p5 = img[rowNext + x + 1];
          const p6 = img[rowNext + x];
          const p7 = img[rowNext + x - 1];
          const p8 = img[rowCurr + x - 1];
          const p9 = img[rowPrev + x - 1];

          const B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          if (B < 2 || B > 6) continue;

          let A = 0;
          if (p2 === 0 && p3 === 1) A++;
          if (p3 === 0 && p4 === 1) A++;
          if (p4 === 0 && p5 === 1) A++;
          if (p5 === 0 && p6 === 1) A++;
          if (p6 === 0 && p7 === 1) A++;
          if (p7 === 0 && p8 === 1) A++;
          if (p8 === 0 && p9 === 1) A++;
          if (p9 === 0 && p2 === 1) A++;
          if (A !== 1) continue;

          if (iter === 0) {
            if (p2 * p4 * p6 === 0 && p4 * p6 * p8 === 0) {
              toClear.push(rowCurr + x);
            }
          } else {
            if (p2 * p4 * p8 === 0 && p2 * p6 * p8 === 0) {
              toClear.push(rowCurr + x);
            }
          }
        }
      }

      if (toClear.length > 0) {
        changed = true;
        for (let k = 0; k < toClear.length; k++) {
          img[toClear[k]] = 0;
        }
      }
    }
  }

  const out = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    out[i] = img[i] ? 255 : 0;
  }
  return out;
}
