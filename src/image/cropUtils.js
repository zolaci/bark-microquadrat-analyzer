/**
 * image/cropUtils.js — Pure geometric helpers for interactive crop, margin crop, and box zoom
 *
 * Authoritative Python v37 reference (`microquadrat_analyzer - ridge detection_v37.py`):
 *   - `execute_interactive_crop` (lines 1855–1878)
 *   - `crop_margins` (lines 1880–1913)
 *   - `on_left_release` box zoom (lines 1430–1452)
 *
 * @module image/cropUtils
 */

/**
 * Compute and validate interactive crop rectangle bounds in image pixel coordinates.
 * Preserves Python's integer truncation (`int(...)`), clamping, and `>= 10x10` requirement.
 *
 * @param {[number, number]} startPt
 * @param {[number, number]} endPt
 * @param {number} imgWidth
 * @param {number} imgHeight
 * @returns {{
 *   valid: boolean,
 *   xMin: number,
 *   yMin: number,
 *   xMax: number,
 *   yMax: number,
 *   width: number,
 *   height: number,
 * }}
 */
export function computeInteractiveCropRect(startPt, endPt, imgWidth, imgHeight) {
  if (!startPt || !endPt || imgWidth <= 0 || imgHeight <= 0) {
    return { valid: false, xMin: 0, yMin: 0, xMax: 0, yMax: 0, width: 0, height: 0 };
  }

  const x1 = Math.trunc(startPt[0]);
  const y1 = Math.trunc(startPt[1]);
  const x2 = Math.trunc(endPt[0]);
  const y2 = Math.trunc(endPt[1]);

  const xMin = Math.max(0, Math.min(x1, x2));
  const xMax = Math.min(imgWidth, Math.max(x1, x2));
  const yMin = Math.max(0, Math.min(y1, y2));
  const yMax = Math.min(imgHeight, Math.max(y1, y2));

  const width = xMax - xMin;
  const height = yMax - yMin;
  const valid = width >= 10 && height >= 10;

  return { valid, xMin, yMin, xMax, yMax, width, height };
}

/**
 * Compute and validate top/bottom margin crop rows from millimetre inputs.
 * Exact port of Python `crop_margins` (lines 1880–1913), with an explicit
 * non-negative guard so negative margins cannot produce invalid buffer slices.
 *
 * @param {number} topMm
 * @param {number} botMm
 * @param {number|null} pxPerCm
 * @param {number} imgHeight
 * @returns {{
 *   valid: boolean,
 *   reason?: 'no-scale'|'invalid-number'|'exceeds-height',
 *   topPx: number,
 *   botPx: number,
 *   newHeight: number,
 * }}
 */
export function computeMarginCropRows(topMm, botMm, pxPerCm, imgHeight) {
  if (pxPerCm === null || pxPerCm === undefined || !(pxPerCm > 0)) {
    return { valid: false, reason: 'no-scale', topPx: 0, botPx: 0, newHeight: imgHeight };
  }

  if (!Number.isFinite(topMm) || !Number.isFinite(botMm) || topMm < 0 || botMm < 0) {
    return { valid: false, reason: 'invalid-number', topPx: 0, botPx: 0, newHeight: imgHeight };
  }

  const topValCm = topMm / 10.0;
  const botValCm = botMm / 10.0;
  const topPx = Math.round(topValCm * pxPerCm);
  const botPx = Math.round(botValCm * pxPerCm);

  if (topPx + botPx >= imgHeight - 10) {
    return { valid: false, reason: 'exceeds-height', topPx, botPx, newHeight: imgHeight - topPx - botPx };
  }

  return {
    valid: true,
    topPx,
    botPx,
    newHeight: imgHeight - topPx - botPx,
  };
}

/**
 * Slice an RGBA buffer to `[xMin, xMax) × [yMin, yMax)`.
 *
 * @param {Uint8ClampedArray|Uint8Array} rgbaData
 * @param {number} srcWidth
 * @param {number} srcHeight
 * @param {number} xMin
 * @param {number} yMin
 * @param {number} xMax
 * @param {number} yMax
 * @returns {{ data: Uint8ClampedArray, width: number, height: number }}
 */
export function cropRgbaBuffer(rgbaData, srcWidth, srcHeight, xMin, yMin, xMax, yMax) {
  const x0 = Math.max(0, Math.min(srcWidth, xMin));
  const y0 = Math.max(0, Math.min(srcHeight, yMin));
  const x1 = Math.max(x0, Math.min(srcWidth, xMax));
  const y1 = Math.max(y0, Math.min(srcHeight, yMax));

  const outW = x1 - x0;
  const outH = y1 - y0;
  const out = new Uint8ClampedArray(outW * outH * 4);
  const rowBytes = outW * 4;

  for (let r = 0; r < outH; r++) {
    const srcStart = ((y0 + r) * srcWidth + x0) * 4;
    const dstStart = r * rowBytes;
    out.set(rgbaData.subarray(srcStart, srcStart + rowBytes), dstStart);
  }

  return { data: out, width: outW, height: outH };
}

/**
 * Compute new `{ scale, panX, panY }` for Box Zoom selection in canvas coordinates,
 * fitting the selected image region at 95% of the available viewport.
 * Exact port of Python `on_left_release` (lines 1437–1451).
 *
 * @param {number} x1 - Canvas X start
 * @param {number} y1 - Canvas Y start
 * @param {number} x2 - Canvas X end
 * @param {number} y2 - Canvas Y end
 * @param {number} canvasW
 * @param {number} canvasH
 * @param {{ scale: number, panX: number, panY: number }} currentView
 * @param {number} imgW
 * @param {number} imgH
 * @returns {{ applied: boolean, scale: number, panX: number, panY: number }}
 */
export function computeBoxZoomView(x1, y1, x2, y2, canvasW, canvasH, currentView, imgW, imgH) {
  const bw = Math.abs(x2 - x1);
  const bh = Math.abs(y2 - y1);

  if (!(bw > 15 && bh > 15) || imgW <= 0 || imgH <= 0) {
    return { applied: false, ...currentView };
  }

  const c2iClamped = (cx, cy) => [
    Math.min(Math.max((cx - currentView.panX) / currentView.scale, 0), imgW - 1),
    Math.min(Math.max((cy - currentView.panY) / currentView.scale, 0), imgH - 1),
  ];

  const [ix1, iy1] = c2iClamped(Math.min(x1, x2), Math.min(y1, y2));
  const [ix2, iy2] = c2iClamped(Math.max(x1, x2), Math.max(y1, y2));

  const wSel = Math.max(1.0, ix2 - ix1);
  const hSel = Math.max(1.0, iy2 - iy1);
  const cw = Math.max(canvasW, 100);
  const ch = Math.max(canvasH, 100);

  const rawScale = Math.min(cw / wSel, ch / hSel) * 0.95;
  const newScale = Math.max(0.01, Math.min(rawScale, 50.0));
  const ixMid = (ix1 + ix2) / 2.0;
  const iyMid = (iy1 + iy2) / 2.0;
  const panX = (cw / 2.0) - (ixMid * newScale);
  const panY = (ch / 2.0) - (iyMid * newScale);

  return { applied: true, scale: newScale, panX, panY };
}
