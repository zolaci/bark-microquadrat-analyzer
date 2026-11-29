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

/** Callback fired when cursor position changes (for status bar). */
let _onCursorMove = null;

// ─────────────────────────────────────────────────────────────────────────────
// Initialisation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Initialise the canvas view module.
 *
 * @param {HTMLCanvasElement} canvasEl
 * @param {{ onCursorMove?: (imgX: number, imgY: number) => void }} [opts]
 */
export function initCanvasView(canvasEl, opts = {}) {
  _canvas = canvasEl;
  _ctx    = canvasEl.getContext('2d', { willReadFrequently: false });
  _onCursorMove = opts.onCursorMove ?? null;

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
  if (_ctx) {
    _ctx.clearRect(0, 0, _canvas.width, _canvas.height);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// View control
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Fit the image to the canvas and centre it (Python: reset_view).
 */
export function resetView() {
  if (!_image || !_canvas) return;

  const cw = _canvas.clientWidth  || _canvas.width;
  const ch = _canvas.clientHeight || _canvas.height;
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

  const { view } = getState();
  const { scale, panX, panY } = view;

  _ctx.clearRect(0, 0, _canvas.width, _canvas.height);

  if (!_image) return;

  const iw = _image.naturalWidth;
  const ih = _image.naturalHeight;

  _ctx.save();
  _ctx.translate(Math.round(panX), Math.round(panY));
  _ctx.scale(scale, scale);
  _ctx.drawImage(_image, 0, 0);
  _ctx.restore();

  // Draw calibration scale frame if calibrated (Python: draw_scale_frame)
  _drawScaleFrame(iw, ih, scale, panX, panY);

  // Future: draw overlay masks, spines, ruler lines here.
  // These will be added in the analysis phase.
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

  // Right-click (button 2) or middle-click (button 1 on some mice via button 1 = 4)
  if (e.button === 2 || e.button === 1) {
    _isPanning = true;
    _panStartX = e.clientX;
    _panStartY = e.clientY;
    _canvas.classList.add('panning');
    e.preventDefault();
  }
}

function _onMouseMove(e) {
  if (!_image) return;

  const rect = _canvas.getBoundingClientRect();
  const cx = e.clientX - rect.left;
  const cy = e.clientY - rect.top;

  if (_onCursorMove) {
    const img = canvasToImage(cx, cy);
    _onCursorMove(img.x, img.y);
  }

  if (_isPanning) {
    const dx = e.clientX - _panStartX;
    const dy = e.clientY - _panStartY;
    _panStartX = e.clientX;
    _panStartY = e.clientY;

    const { view } = getState();
    setState({ view: { panX: view.panX + dx, panY: view.panY + dy } });
    render();
  }
}

function _onMouseUp(e) {
  if (e.button === 2 || e.button === 1) {
    _isPanning = false;
    _canvas.classList.remove('panning');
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

  const w = wrapper.clientWidth;
  const h = wrapper.clientHeight;

  if (_canvas.width !== w || _canvas.height !== h) {
    _canvas.width  = w;
    _canvas.height = h;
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
