/**
 * image/CanvasView.js — Canvas rendering engine
 *
 * Manages the main image viewing canvas:
 *  - Drawing the image with correct scale and pan offset.
 *  - Zoom (mouse-wheel + buttons) anchored to cursor position.
 *  - Pan (right-drag / middle-drag).
 *  - Coordinate conversion: canvas ↔ image pixel space.
 *  - Overlay rendering (placeholder; hooks for future algorithm results).
 *  - Cursor position reporting (for status bar).
 *
 * This module does NOT perform any scientific computation.
 * It receives its data from outside (image element, overlay masks, etc.).
 *
 * Python equivalents:
 *   reset_view, refresh, draw, on_zoom, on_pan_start, on_pan_drag,
 *   c2i, i2c, draw_scale_frame
 *
 * @module image/CanvasView
 */

import { getState, setState } from '../state/AppState.js';
import { maskToOverlayCanvas } from './imageUtils.js';

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

const MIN_SCALE = 0.02;
const MAX_SCALE = 50.0;
const ZOOM_FACTOR_WHEEL = 1.15;
const ZOOM_FACTOR_BTN   = 1.25;

// ─────────────────────────────────────────────────────────────────────────────
// Module state
// ─────────────────────────────────────────────────────────────────────────────

/** @type {HTMLCanvasElement|null} */
let _canvas = null;

/** @type {CanvasRenderingContext2D|null} */
let _ctx = null;

/** @type {HTMLImageElement|null} */
let _image = null;

/** Is the user currently panning? */
let _isPanning = false;

/** Canvas coords where pan started. */
let _panStartX = 0;
let _panStartY = 0;
let _panMoved  = false;
let _rightDownX = 0;
let _rightDownY = 0;

/** Callback fired when cursor position changes (for status bar). */
let _onCursorMove = null;
let _onLeftClick  = null;
let _onRightClick = null;

/** Cached offscreen overlay canvases to keep pan/zoom fast. */
let _cachedMaskRef = null;
let _cachedMaskLayer = null;
let _cachedMaskCanvas = null;

let _cachedSkelRef = null;
let _cachedSkelCanvas = null;

let _cachedRidgeRef = null;
let _cachedRidgeCanvas = null;

let _cachedSideRef = null;
let _cachedSideCanvas = null;

let _cachedRidgeSkelRef = null;
let _cachedRidgeSkelCanvas = null;

const MASK_LAYER_COLORS = {
  final:        [255, 82, 82, 255],   // #ff5252 (matches UI swatch & Python red overlay)
  fused:        [255, 112, 67, 255],  // #ff7043
  dark:         [171, 71, 188, 255],  // #ab47bc
  reddishBrown: [255, 167, 38, 255],  // #ffa726
  light:        [255, 238, 88, 255],  // #ffee58
};

const RIDGE_COLOR       = [0, 255, 0, 255];     // #00ff00 (matches Python BGR [0, 255, 0])
const SIDE_COLOR        = [255, 0, 255, 255];   // #ff00ff (matches Python BGR [255, 0, 255])
const SPINE_COLOR       = [64, 196, 255, 255];  // #40c4ff (matches UI swatch)
const RIDGE_SPINE_COLOR = [255, 165, 0, 255];   // #ffa500 / #ff9800 (matches Python BGR [0, 165, 255])

// ─────────────────────────────────────────────────────────────────────────────
// Initialisation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Initialise the canvas view module.
 *
 * @param {HTMLCanvasElement} canvasEl
 * @param {{
 *   onCursorMove?: (imgX: number|null, imgY: number|null) => void,
 *   onLeftClick?: (imgX: number, imgY: number) => void,
 *   onRightClick?: (imgX: number, imgY: number, clientX: number, clientY: number) => void,
 * }} [opts]
 */
export function initCanvasView(canvasEl, opts = {}) {
  _canvas = canvasEl;
  _ctx    = canvasEl.getContext('2d', { willReadFrequently: false });
  _onCursorMove = opts.onCursorMove ?? null;
  _onLeftClick  = opts.onLeftClick ?? null;
  _onRightClick = opts.onRightClick ?? null;

  _attachEventListeners();
  _startResizeObserver();
}

// ─────────────────────────────────────────────────────────────────────────────
// Image management
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Load a new image into the viewer and reset the view.
 *
 * @param {HTMLImageElement} imageEl
 */
export function setImage(imageEl) {
  _image = imageEl;
  resetView();
}

/**
 * Remove the current image from the viewer.
 */
export function clearImage() {
  _image = null;
  _clearOverlayCaches();
  if (_ctx) {
    _ctx.clearRect(0, 0, _canvas.width, _canvas.height);
  }
}

export function clearOverlayCache() {
  _clearOverlayCaches();
}

function _clearOverlayCaches() {
  _cachedMaskRef = null;
  _cachedMaskLayer = null;
  _cachedMaskCanvas = null;
  _cachedSkelRef = null;
  _cachedSkelCanvas = null;
  _cachedRidgeRef = null;
  _cachedRidgeCanvas = null;
  _cachedSideRef = null;
  _cachedSideCanvas = null;
  _cachedRidgeSkelRef = null;
  _cachedRidgeSkelCanvas = null;
}

// ─────────────────────────────────────────────────────────────────────────────
// View control
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Fit the image to the canvas and centre it (Python: reset_view).
 */
export function resetView() {
  if (!_image || !_canvas) return;

  const wrapper = _canvas.parentElement;
  const cw = wrapper?.clientWidth  || _canvas.clientWidth  || _canvas.width;
  const ch = wrapper?.clientHeight || _canvas.clientHeight || _canvas.height;
  const iw = _image.naturalWidth;
  const ih = _image.naturalHeight;

  const scale = Math.min(cw / iw, ch / ih) * 0.90;
  const panX  = (cw - iw * scale) / 2;
  const panY  = (ch - ih * scale) / 2;

  setState({ view: { scale, panX, panY } });
  render();
}

/**
 * Zoom in by ZOOM_FACTOR_BTN, centred on the canvas midpoint.
 */
export function zoomIn() {
  if (!_image || !_canvas) return;
  const cx = _canvas.clientWidth  / 2;
  const cy = _canvas.clientHeight / 2;
  _applyZoom(ZOOM_FACTOR_BTN, cx, cy);
}

/**
 * Zoom out by ZOOM_FACTOR_BTN, centred on the canvas midpoint.
 */
export function zoomOut() {
  if (!_image || !_canvas) return;
  const cx = _canvas.clientWidth  / 2;
  const cy = _canvas.clientHeight / 2;
  _applyZoom(1 / ZOOM_FACTOR_BTN, cx, cy);
}

/**
 * Trigger a full redraw.
 */
export function render() {
  if (!_ctx || !_canvas) return;

  _syncCanvasSize();

  const { view, overlays, analysis, selectedFissureId, hoverDepthId, mode } = getState();
  const { scale, panX, panY } = view;
  const dpr = window.devicePixelRatio || 1;

  _canvas.style.cursor = mode === 'ADD_DEPTH' ? 'crosshair' : '';

  _ctx.setTransform(1, 0, 0, 1, 0, 0);
  _ctx.clearRect(0, 0, _canvas.width, _canvas.height);

  if (!_image) return;

  // Render in CSS-pixel logical coordinates scaled to the physical HiDPI backing store
  _ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const iw = _image.naturalWidth;
  const ih = _image.naturalHeight;

  _ctx.save();
  _ctx.translate(panX, panY);
  _ctx.scale(scale, scale);

  // Use high-quality interpolation for the original photo (disable only at deep >=300% pixel inspection)
  _ctx.imageSmoothingEnabled = scale < 3.0;
  _ctx.imageSmoothingQuality = 'high';
  _ctx.drawImage(_image, 0, 0);

  // Keep binary segmentation masks & 1-px skeletons crisp and aligned
  _ctx.imageSmoothingEnabled = false;

  // 1. Segmentation mask overlays (0.35 alpha blending, matching Python v37)
  if (overlays.ridge) {
    const ridgeCanvas = _getSimpleMaskCanvas(
      analysis?.ridgeMask,
      RIDGE_COLOR,
      () => _cachedRidgeRef,
      (v) => { _cachedRidgeRef = v; },
      () => _cachedRidgeCanvas,
      (v) => { _cachedRidgeCanvas = v; },
    );
    if (ridgeCanvas) {
      _ctx.save();
      _ctx.globalAlpha = 0.35;
      _ctx.drawImage(ridgeCanvas, 0, 0);
      _ctx.restore();
    }
  }

  if (overlays.side) {
    const sideCanvas = _getSimpleMaskCanvas(
      analysis?.sideMask,
      SIDE_COLOR,
      () => _cachedSideRef,
      (v) => { _cachedSideRef = v; },
      () => _cachedSideCanvas,
      (v) => { _cachedSideCanvas = v; },
    );
    if (sideCanvas) {
      _ctx.save();
      _ctx.globalAlpha = 0.35;
      _ctx.drawImage(sideCanvas, 0, 0);
      _ctx.restore();
    }
  }

  if (overlays.fissures) {
    const maskCanvas = _getMaskOverlayCanvas(analysis, overlays.maskLayer || 'final');
    if (maskCanvas) {
      _ctx.save();
      _ctx.globalAlpha = 0.35;
      _ctx.drawImage(maskCanvas, 0, 0);
      _ctx.restore();
    }
  }

  // 2. Fissure & Ridge skeleton overlays (opaque, matching Python v37)
  if (overlays.spines) {
    const skelCanvas = _getSkeletonOverlayCanvas(analysis);
    if (skelCanvas) {
      _ctx.drawImage(skelCanvas, 0, 0);
    }
  }

  if (overlays.ridgeSpines) {
    const ridgeSkelCanvas = _getSimpleMaskCanvas(
      analysis?.ridgeSkeleton,
      RIDGE_SPINE_COLOR,
      () => _cachedRidgeSkelRef,
      (v) => { _cachedRidgeSkelRef = v; },
      () => _cachedRidgeSkelCanvas,
      (v) => { _cachedRidgeSkelCanvas = v; },
    );
    if (ridgeSkelCanvas) {
      _ctx.drawImage(ridgeSkelCanvas, 0, 0);
    }
  }

  _ctx.restore();

  // 3. Selected patch highlight & geometric spine overlay (in canvas space for crisp 1-2px lines)
  if (selectedFissureId != null && analysis?.fissureMetrics?.length) {
    _drawSelectedPatchHighlight(analysis, selectedFissureId, scale, panX, panY);
  }

  // 4. Depth-measured spine sub-segments & hover tooltip (Python lines 1292–1328)
  if (overlays.spines && analysis?.fissureDepthRecords?.length) {
    _drawDepthSubsegments(analysis.fissureDepthRecords, hoverDepthId, scale, panX, panY);
  }

  // 5. Calibration scale frame if calibrated (Python: draw_scale_frame)
  _drawScaleFrame(iw, ih, scale, panX, panY);
}

function _getMaskOverlayCanvas(analysis, maskLayer) {
  if (!analysis) return null;

  let targetData = null;
  let w = 0;
  let h = 0;

  if (maskLayer === 'final') {
    if (analysis.fissureMask) {
      targetData = analysis.fissureMask.data;
      w = analysis.fissureMask.width;
      h = analysis.fissureMask.height;
    }
  } else if (analysis.intermediateMasks && analysis.intermediateMasks[maskLayer]) {
    targetData = analysis.intermediateMasks[maskLayer];
    w = analysis.intermediateMasks.width;
    h = analysis.intermediateMasks.height;
  }

  if (!targetData) {
    _cachedMaskRef = null;
    _cachedMaskLayer = null;
    _cachedMaskCanvas = null;
    return null;
  }

  if (_cachedMaskRef !== targetData || _cachedMaskLayer !== maskLayer) {
    const color = MASK_LAYER_COLORS[maskLayer] || MASK_LAYER_COLORS.final;
    _cachedMaskCanvas = maskToOverlayCanvas(targetData, w, h, color);
    _cachedMaskRef = targetData;
    _cachedMaskLayer = maskLayer;
  }

  return _cachedMaskCanvas;
}

function _getSkeletonOverlayCanvas(analysis) {
  const skel = analysis?.fissureSkeleton;
  if (!skel || !skel.data) {
    _cachedSkelRef = null;
    _cachedSkelCanvas = null;
    return null;
  }

  if (_cachedSkelRef !== skel.data) {
    _cachedSkelCanvas = maskToOverlayCanvas(skel.data, skel.width, skel.height, SPINE_COLOR);
    _cachedSkelRef = skel.data;
  }

  return _cachedSkelCanvas;
}

function _getSimpleMaskCanvas(maskObj, color, getRef, setRef, getCanvas, setCanvas) {
  if (!maskObj || !maskObj.data) {
    setRef(null);
    setCanvas(null);
    return null;
  }
  if (getRef() !== maskObj.data) {
    setCanvas(maskToOverlayCanvas(maskObj.data, maskObj.width, maskObj.height, color));
    setRef(maskObj.data);
  }
  return getCanvas();
}

function _drawSelectedPatchHighlight(analysis, fissureId, scale, panX, panY) {
  const metric = analysis.fissureMetrics.find((m) => m.id === fissureId);
  if (!metric) return;

  const ctx = _ctx;
  ctx.save();

  if (metric.bbox) {
    const bx = panX + metric.bbox.x * scale;
    const by = panY + metric.bbox.y * scale;
    const bw = metric.bbox.w * scale;
    const bh = metric.bbox.h * scale;

    ctx.strokeStyle = '#ffd740';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(bx, by, bw, bh);
    ctx.setLineDash([]);

    ctx.fillStyle = '#ffd740';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(`#${metric.id}`, bx, Math.max(12, by - 4));
  }

  const spineSegs = analysis.fissureSpinePts?.[fissureId];
  if (spineSegs && spineSegs.length > 0) {
    ctx.strokeStyle = '#ffd740';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const seg of spineSegs) {
      if (seg.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(panX + seg[0][0] * scale, panY + seg[0][1] * scale);
      for (let i = 1; i < seg.length; i++) {
        ctx.lineTo(panX + seg[i][0] * scale, panY + seg[i][1] * scale);
      }
      ctx.stroke();
    }
  }

  ctx.restore();
}

function _drawDepthSubsegments(records, hoverDepthId, scale, panX, panY) {
  const ctx = _ctx;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  let hoveredRec = null;

  for (const rec of records) {
    const subSeg = rec.sub_seg;
    if (!subSeg || subSeg.length < 2) continue;

    const isHov = rec.id === hoverDepthId;
    if (isHov) hoveredRec = rec;

    const thick = isHov ? 6 : 4;
    const outlineW = thick + 3;

    ctx.beginPath();
    ctx.moveTo(panX + subSeg[0][0] * scale, panY + subSeg[0][1] * scale);
    for (let i = 1; i < subSeg.length; i++) {
      ctx.lineTo(panX + subSeg[i][0] * scale, panY + subSeg[i][1] * scale);
    }

    // White outline below blue
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = outlineW;
    ctx.stroke();

    // Blue spine on top
    ctx.strokeStyle = '#40c4ff';
    ctx.lineWidth = thick;
    ctx.stroke();
  }

  if (hoveredRec) {
    const subSeg = hoveredRec.sub_seg;
    const mid = subSeg[Math.floor(subSeg.length / 2)];
    const cx = panX + mid[0] * scale;
    const cy = panY + mid[1] * scale;
    const tip = `Depth: ${hoveredRec.depth_mm.toFixed(1)} mm (len: ${hoveredRec.length_cm.toFixed(1)} cm)`;
    ctx.font = 'bold 11px sans-serif';
    const tw = Math.max(tip.length * 6.5, ctx.measureText(tip).width + 10);

    ctx.fillStyle = '#263238';
    ctx.strokeStyle = '#ffd600';
    ctx.lineWidth = 1;
    ctx.fillRect(cx + 8, cy - 22, tw, 18);
    ctx.strokeRect(cx + 8, cy - 22, tw, 18);

    ctx.fillStyle = '#ffd600';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(tip, cx + 12, cy - 13);
  }

  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
// Coordinate conversion (Python: c2i, i2c)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Convert canvas (display) coordinates to image pixel coordinates.
 * Python: c2i(cx, cy)
 *
 * @param {number} cx - Canvas x
 * @param {number} cy - Canvas y
 * @returns {{ x: number, y: number }} Image pixel coords (may be outside image bounds)
 */
export function canvasToImage(cx, cy) {
  const { view } = getState();
  return {
    x: (cx - view.panX) / view.scale,
    y: (cy - view.panY) / view.scale,
  };
}

/**
 * Convert image pixel coordinates to canvas (display) coordinates.
 * Python: i2c(ix, iy)
 *
 * @param {number} ix - Image x
 * @param {number} iy - Image y
 * @returns {{ x: number, y: number }} Canvas coords
 */
export function imageToCanvas(ix, iy) {
  const { view } = getState();
  return {
    x: view.panX + ix * view.scale,
    y: view.panY + iy * view.scale,
  };
}

/**
 * Returns the current zoom level as a percentage string (e.g. "85%").
 * @returns {string}
 */
export function getZoomPercent() {
  const { view } = getState();
  return `${Math.round(view.scale * 100)}%`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Scale frame overlay (Python: draw_scale_frame)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Draw a calibration scale frame and tick marks on the canvas.
 * Only drawn when pxPerCm is set.
 *
 * @param {number} iw    - Image width in pixels
 * @param {number} ih    - Image height in pixels
 * @param {number} scale
 * @param {number} panX
 * @param {number} panY
 */
function _drawScaleFrame(iw, ih, scale, panX, panY) {
  const { pxPerCm } = getState();
  if (!pxPerCm) return;

  const ctx = _ctx;
  const x0 = panX, y0 = panY;
  const x1 = panX + iw * scale;
  const y1 = panY + ih * scale;

  // Border rectangle
  ctx.save();
  ctx.strokeStyle = '#00e676';
  ctx.lineWidth   = 2;
  ctx.strokeRect(x0, y0, iw * scale, ih * scale);

  // Horizontal ticks (every 0.5 cm)
  const wCm = iw / pxPerCm;
  const hCm = ih / pxPerCm;
  const pxPerHalfCm = pxPerCm * 0.5 * scale;

  ctx.lineWidth = 1;

  for (let halfCms = 0; halfCms * 0.5 <= wCm + 0.001; halfCms++) {
    const cm      = halfCms * 0.5;
    const cx      = x0 + cm * pxPerCm * scale;
    const isCm    = halfCms % 2 === 0;
    const tickLen = isCm ? 10 : 5;
    ctx.strokeStyle = isCm ? '#00e676' : '#80deea';
    ctx.beginPath();
    ctx.moveTo(cx, y0);
    ctx.lineTo(cx, y0 - tickLen);
    ctx.stroke();

    if (isCm && scale > 0.12) {
      ctx.fillStyle  = '#00e676';
      ctx.font       = 'bold 10px sans-serif';
      ctx.textAlign  = 'center';
      ctx.fillText(`${Math.round(cm)} cm`, cx, y0 - 14);
    }
  }

  // Vertical ticks (every 0.5 cm)
  for (let halfCms = 0; halfCms * 0.5 <= hCm + 0.001; halfCms++) {
    const cm      = halfCms * 0.5;
    const cy      = y0 + cm * pxPerCm * scale;
    const isCm    = halfCms % 2 === 0;
    const tickLen = isCm ? 10 : 5;
    ctx.strokeStyle = isCm ? '#00e676' : '#80deea';
    ctx.beginPath();
    ctx.moveTo(x0, cy);
    ctx.lineTo(x0 - tickLen, cy);
    ctx.stroke();

    if (isCm && scale > 0.12) {
      ctx.fillStyle  = '#00e676';
      ctx.font       = 'bold 10px sans-serif';
      ctx.textAlign  = 'right';
      ctx.fillText(`${Math.round(cm)} cm`, x0 - 14, cy + 4);
    }
  }

  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
// Event listeners
// ─────────────────────────────────────────────────────────────────────────────

function _attachEventListeners() {
  if (!_canvas) return;

  // Zoom on mouse wheel
  _canvas.addEventListener('wheel', _onWheel, { passive: false });

  // Pan on right-drag or middle-drag
  _canvas.addEventListener('mousedown',  _onMouseDown);
  _canvas.addEventListener('mousemove',  _onMouseMove);
  _canvas.addEventListener('mouseup',    _onMouseUp);
  _canvas.addEventListener('mouseleave', _onMouseLeave);

  // Touch zoom / pan (basic support)
  _canvas.addEventListener('touchstart', _onTouchStart, { passive: false });
  _canvas.addEventListener('touchmove',  _onTouchMove,  { passive: false });
  _canvas.addEventListener('touchend',   _onTouchEnd);

  // Prevent context menu on right-click (used for pan)
  _canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

// ── Mouse wheel zoom ───────────────────────────────────────

function _onWheel(e) {
  if (!_image) return;
  e.preventDefault();

  const factor = e.deltaY < 0 ? ZOOM_FACTOR_WHEEL : 1 / ZOOM_FACTOR_WHEEL;
  const rect   = _canvas.getBoundingClientRect();
  const cx     = e.clientX - rect.left;
  const cy     = e.clientY - rect.top;

  _applyZoom(factor, cx, cy);
}

// ── Mouse pan (right button or middle button) ──────────────

function _onMouseDown(e) {
  if (!_image) return;

  // Left-click (button 0)
  if (e.button === 0 && _onLeftClick) {
    const rect = _canvas.getBoundingClientRect();
    const img = canvasToImage(e.clientX - rect.left, e.clientY - rect.top);
    _onLeftClick(img.x, img.y);
    return;
  }

  // Right-click (button 2) or middle-click (button 1 on some mice via button 1 = 4)
  if (e.button === 2 || e.button === 1) {
    _isPanning = true;
    _panMoved = false;
    _panStartX = e.clientX;
    _panStartY = e.clientY;
    _rightDownX = e.clientX;
    _rightDownY = e.clientY;
    _canvas.classList.add('panning');
    e.preventDefault();
  }
}

function _onMouseMove(e) {
  if (!_image) return;

  const rect = _canvas.getBoundingClientRect();
  const cx = e.clientX - rect.left;
  const cy = e.clientY - rect.top;
  const img = canvasToImage(cx, cy);

  if (_onCursorMove) {
    _onCursorMove(img.x, img.y);
  }

  if (_isPanning) {
    if (Math.hypot(e.clientX - _rightDownX, e.clientY - _rightDownY) > 4) {
      _panMoved = true;
    }
    const dx = e.clientX - _panStartX;
    const dy = e.clientY - _panStartY;
    _panStartX = e.clientX;
    _panStartY = e.clientY;

    const { view } = getState();
    setState({ view: { panX: view.panX + dx, panY: view.panY + dy } });
    render();
    return;
  }

  // Hover detection for depth-measured spine sub-segments (Python lines 1627–1642)
  const { overlays, analysis, view, hoverDepthId } = getState();
  const records = analysis?.fissureDepthRecords;
  if (overlays.spines && records && records.length > 0) {
    let bestId = null;
    let bestDist = Infinity;
    for (const rec of records) {
      if (!rec.sub_seg) continue;
      for (const sp of rec.sub_seg) {
        const d = Math.hypot(sp[0] - img.x, sp[1] - img.y);
        if (d < bestDist) {
          bestDist = d;
          bestId = rec.id;
        }
      }
    }
    const newHover = (bestDist * view.scale) < 20 ? bestId : null;
    if (newHover !== hoverDepthId) {
      setState({ hoverDepthId: newHover });
    }
  } else if (hoverDepthId !== null) {
    setState({ hoverDepthId: null });
  }
}

function _onMouseUp(e) {
  if (e.button === 2 || e.button === 1) {
    const wasRightClickNoDrag = e.button === 2 && !_panMoved;
    _isPanning = false;
    _canvas.classList.remove('panning');
    if (wasRightClickNoDrag && _onRightClick && _image) {
      const rect = _canvas.getBoundingClientRect();
      const img = canvasToImage(e.clientX - rect.left, e.clientY - rect.top);
      _onRightClick(img.x, img.y, e.clientX, e.clientY);
    }
  }
}

function _onMouseLeave() {
  _isPanning = false;
  _canvas.classList.remove('panning');
  if (_onCursorMove) _onCursorMove(null, null);
}

// ── Touch support ──────────────────────────────────────────

let _lastTouchDist = null;

function _onTouchStart(e) {
  if (!_image) return;
  if (e.touches.length === 2) {
    _lastTouchDist = _touchDist(e.touches);
    e.preventDefault();
  } else if (e.touches.length === 1) {
    _isPanning = true;
    _panStartX = e.touches[0].clientX;
    _panStartY = e.touches[0].clientY;
    e.preventDefault();
  }
}

function _onTouchMove(e) {
  if (!_image) return;
  e.preventDefault();

  if (e.touches.length === 2 && _lastTouchDist !== null) {
    const newDist = _touchDist(e.touches);
    const factor  = newDist / _lastTouchDist;
    _lastTouchDist = newDist;

    const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
    const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
    const rect  = _canvas.getBoundingClientRect();
    _applyZoom(factor, midX - rect.left, midY - rect.top);

  } else if (e.touches.length === 1 && _isPanning) {
    const dx = e.touches[0].clientX - _panStartX;
    const dy = e.touches[0].clientY - _panStartY;
    _panStartX = e.touches[0].clientX;
    _panStartY = e.touches[0].clientY;

    const { view } = getState();
    setState({ view: { panX: view.panX + dx, panY: view.panY + dy } });
    render();
  }
}

function _onTouchEnd() {
  _isPanning = false;
  _lastTouchDist = null;
}

function _touchDist(touches) {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

// ─────────────────────────────────────────────────────────────────────────────
// Zoom helper
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Apply a zoom factor centred on a canvas point (cx, cy).
 * Python: on_zoom_step
 *
 * @param {number} factor
 * @param {number} cx
 * @param {number} cy
 */
function _applyZoom(factor, cx, cy) {
  const { view } = getState();
  const oldScale  = view.scale;
  const newScale  = Math.min(MAX_SCALE, Math.max(MIN_SCALE, oldScale * factor));
  const ratio     = newScale / oldScale;

  setState({
    view: {
      scale: newScale,
      panX:  cx - (cx - view.panX) * ratio,
      panY:  cy - (cy - view.panY) * ratio,
    },
  });

  render();
}

// ─────────────────────────────────────────────────────────────────────────────
// Canvas size management
// ─────────────────────────────────────────────────────────────────────────────

function _syncCanvasSize() {
  if (!_canvas) return;
  const wrapper = _canvas.parentElement;
  if (!wrapper) return;

  const cw = wrapper.clientWidth;
  const ch = wrapper.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  const targetW = Math.max(1, Math.round(cw * dpr));
  const targetH = Math.max(1, Math.round(ch * dpr));

  if (_canvas.width !== targetW || _canvas.height !== targetH) {
    _canvas.width  = targetW;
    _canvas.height = targetH;
    _canvas.style.width  = `${cw}px`;
    _canvas.style.height = `${ch}px`;
  }
}

function _startResizeObserver() {
  if (!_canvas || typeof ResizeObserver === 'undefined') return;
  const wrapper = _canvas.parentElement;
  if (!wrapper) return;

  const observer = new ResizeObserver(() => {
    _syncCanvasSize();
    if (_image) render();
  });

  observer.observe(wrapper);
}
