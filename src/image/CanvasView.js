import { fitWithScale, paintMobileScale } from './mobileScale.js';
import { inspectingFeatures, viewingPatterns } from '../pattern/view.js';
import { drawPatterns, pickFeature } from '../pattern/overlay.js';
import { initPrecisionPointer } from '../ui/precision.js';
import {cursorCm,scrollAxis,panAt,attachScrollbars,scrollView,gestureView,touchCentre,graduationStyle} from '../ui/viewport.js';
import {nearestDepth,depthNote,patchNote,paintNote,paintLayers} from './annotations.js';
/**
 * image/CanvasView.js — Canvas rendering engine
 *
 * Manages the main image viewing canvas:
 *  - Drawing the image with correct scale and pan offset.
 *  - Wheel and trackpad panning, with cursor-anchored pinch zoom.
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

import { getLanguage, t } from '../i18n/index.js';
import { blocksHover, findHoveredVx, buildVxDrawCommands, paintVx, longLabel } from '../../js/overlay/vx_overlay.js';
import { getState, setState } from '../state/AppState.js';
import { getNearestPointIndex } from '../algorithms/rectification.js';
import { projectPointOnPolyline } from '../algorithms/geometry.js';
import { computeBoxZoomView } from './cropUtils.js';

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

const MIN_SCALE = 0.02;
const MAX_SCALE = 50.0;
const ZOOM_OUT_STEP = 0.85;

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
let syncScrollbars;
let pointer = null, cursorFrame = null;
let calibrationHover = null;
let touchPointer = false;
let aim;
const compact = () => document.documentElement.classList.contains('compact');

export function togglePrecision() {
  dismissPointer();
  aim.toggle();
}

export function dismissPointer() {
  if (gesture?.aiming || mouseAim) cancelGesture();
  aim?.dismiss();
}

export function aimDemoPoint(point) {
  return aim.practice(point);
}

function updateCursor() {
  if (cursorFrame!==null) return;
  cursorFrame=requestAnimationFrame(()=>{
    cursorFrame=null;
    const state = getState();
    const cm = _image && pointer && cursorCm(...pointer,state);
    const img = _image && pointer && canvasToImage(...pointer);
    const point = img && [img.x,img.y];
    const { mode, rectification, view } = state;
    const calibrating = mode === 'CALIB_P1' || mode === 'CALIB_P2';
    const mark = calibrating && point && !_isPanning && !view.zoomBoxActive && rectification.calibRef2Idx == null
      ? getNearestPointIndex(rectification.currentLine?.points, point, view.scale) : null;
    const nearby = mark === rectification.calibRef1Idx ? null : mark;
    if (nearby !== calibrationHover) {
      calibrationHover = nearby;
      render();
    }
    const aiming = touchPointer && compact();
    const patterns = viewingPatterns(state);
    if (inspectingFeatures(state) && !touchPointer) {
      const feature = point && !_isPanning && pickFeature(state, point, false);
      const id = feature?.id;
      if (id !== state.featurePreview?.id) setState({featurePreview: id ? {id} : null});
    }
    const hoverDepthId = !patterns && state.overlays.fissureBottoms && !_isPanning && !(touchPointer && state.mode) &&
      !(aiming && state.view.zoomBoxActive)
      ? nearestDepth(state.analysis.fissureDepthRecords ?? [], point, state.view.scale) : null;
    if (aiming) {
      const { vxRecords, fissureDepthRecords } = state.analysis;
      const hoverVx = !patterns && point && !state.mode && !state.view.zoomBoxActive
        ? findHoveredVx(vxRecords, point[0], point[1], state.view.scale) : null;
      // Keep values visible below the finger and
      // update both highlights once per frame even on fast touch displays.
      const depth = hoverDepthId != null && fissureDepthRecords.find(r => r.id === hoverDepthId);
      const vx = vxRecords[hoverVx];
      aim.setReading([depth && depthNote(depth), vx && (getLanguage() === 'hu'
        ? t('note.' + vx.cls) + ' ' + vx.kind + ' #' + vx.id : longLabel(vx))].filter(Boolean).join(' · '));
      if (hoverDepthId !== state.hoverDepthId || hoverVx !== state.hoverVx) setState({hoverDepthId, hoverVx});
    } else if (hoverDepthId !== state.hoverDepthId) setState({hoverDepthId});
    // Preview the patch under the moving tip. Once confirmed, keep its
    // measurements visible until the next selection.
    const hover = !touchPointer || (compact() ? point && aim.active : !point);
    if (state.mode === 'INSPECT' && hover) _onInspectHover?.(_isPanning ? null : point);
    const coords=cm
      ? 'X: '+cm[0].toFixed(2)+' cm   Y: '+cm[1].toFixed(2)+' cm'
      : 'X: - cm   Y: - cm';
    for (const id of ['cursor-coords','touch-coords']) {
      const output = document.getElementById(id);
      if (id === 'touch-coords') output.hidden = !cm || !aiming;
      if (output.textContent !== coords) output.textContent = coords;
    }
  });
}
let _onInspectHover;
let _onLeftClick    = null;
let _onRightClick   = null;
let _onCropComplete = null;

/** Transient drag & hover preview state (kept out of AppState to avoid 60fps DOM updates). */
let _isDraggingBoxZoom = false;
let _zoomBoxStart = null;
let _zoomBoxEnd   = null;

let _isDraggingCrop = false;
let _cropStartPt    = null;
let _cropEndPt      = null;

let _previewPolylinePt = null;
let _previewGraduationPt     = null;
let _previewGraduationNormal = null;
let _windowMouseUpAttached = false;

// The three class masks are mutually exclusive. Cache them together and
// keep the two opaque line layers on one more surface in their drawing order.
const maskLayers = {}, lineLayers = {};

const FISSURE_COLOR = [255,82,82,255];
const RIDGE_COLOR       = [0, 255, 0, 255];     // #00ff00 (matches Python BGR [0, 255, 0])
const SIDE_COLOR        = [255, 0, 255, 255];   // #ff00ff (matches Python BGR [255, 0, 255])
const FISSURE_BOTTOM_COLOR       = [64, 196, 255, 255];  // #40c4ff (matches UI swatch)
const RIDGE_TOP_COLOR = [255, 165, 0, 255];   // #ffa500 / #ff9800 (matches Python BGR [0, 165, 255])

// ─────────────────────────────────────────────────────────────────────────────
// Initialisation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Initialise the canvas view module.
 *
 * @param {HTMLCanvasElement} canvasEl
 * @param {{
 *   onLeftClick?: (imgX: number, imgY: number) => void,
 *   onRightClick?: (imgX: number, imgY: number, clientX: number, clientY: number) => void,
 * }} [opts]
 */
export function initCanvasView(canvasEl, opts = {}) {
  _canvas = canvasEl;
  _ctx    = canvasEl.getContext('2d', { willReadFrequently: false });
  syncScrollbars=attachScrollbars((axis,pan)=>{
    setState({view:{[axis]:pan}});
    render();
  });
  syncScrollbars(getState().view,null);
  _onInspectHover = opts.onInspectHover;
  _onLeftClick    = opts.onLeftClick ?? null;
  _onRightClick   = opts.onRightClick ?? null;
  _onCropComplete = opts.onCropComplete ?? null;

  aim = initPrecisionPointer(_canvas, {
    removing: opts.removing,
    preview: previewTouch,
    commit: commitTouch,
  });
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
  gesture = null;
  _image = imageEl;
  pointer = null;
  resetView();
}

/**
 * Remove the current image from the viewer.
 */
export function clearImage() {
  _image = null;
  pointer=null;
  updateCursor();
  syncScrollbars(getState().view,null);
  _clearOverlayCaches();
  clearTransientPreviews();
  if (_ctx) {
    _ctx.clearRect(0, 0, _canvas.width, _canvas.height);
  }
}

export function clearTransientPreviews() {
  calibrationHover = null;
  dismissPointer();
  gesture = null;
  _isDraggingBoxZoom = false;
  _zoomBoxStart = null;
  _zoomBoxEnd = null;
  _isDraggingCrop = false;
  _cropStartPt = null;
  _cropEndPt = null;
  _previewPolylinePt = null;
  _previewGraduationPt = null;
  _previewGraduationNormal = null;
}

export function getPreviewGraduationPoint() {
  return _previewGraduationPt;
}

export function clearOverlayCache() {
  _clearOverlayCaches();
}

function _clearOverlayCaches() {
  for (const layer of [maskLayers,lineLayers]) {
    if (layer.canvas) layer.canvas.width = layer.canvas.height = 0;
    layer.canvas = layer.refs = null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// View control
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Fit the image to the canvas and centre it (Python: reset_view).
 */
export function resetView() {
  dismissPointer();
  if (!_image || !_canvas) return;

  const wrapper = _canvas.parentElement;
  const cw = wrapper?.clientWidth  || _canvas.clientWidth  || _canvas.width;
  const ch = wrapper?.clientHeight || _canvas.clientHeight || _canvas.height;
  const iw = _image.naturalWidth;
  const ih = _image.naturalHeight;

  if (compact() && getState().pxPerCm) {
    setState({ view: fitWithScale(cw, ch, iw, ih) });
    render();
    return;
  }
  const scale = Math.min(cw / iw, ch / ih) * 0.90;
  const panX  = (cw - iw * scale) / 2;
  const panY  = (ch - ih * scale) / 2;

  setState({ view: { scale, panX, panY } });
  render();
}

/**
 * Zoom in by the inverse of one zoom-out step, centred on the canvas midpoint.
 */
export function zoomIn() {
  if (!_image || !_canvas) return;
  const cx = _canvas.clientWidth  / 2;
  const cy = _canvas.clientHeight / 2;
  _applyZoom(1 / ZOOM_OUT_STEP, cx, cy);
}

/**
 * Zoom out by one step, centred on the canvas midpoint.
 */
export function zoomOut() {
  if (!_image || !_canvas) return;
  const cx = _canvas.clientWidth  / 2;
  const cy = _canvas.clientHeight / 2;
  _applyZoom(ZOOM_OUT_STEP, cx, cy);
}

/**
 * Trigger a full redraw.
 */
export function render(png = false) {
  if (!_ctx || !_canvas) return;

  _syncCanvasSize();

  if (_image) {
    const v=getState().view;
    const x=scrollAxis(_canvas.parentElement.clientWidth,_image.naturalWidth,v.scale,v.panX);
    const y=scrollAxis(_canvas.parentElement.clientHeight,_image.naturalHeight,v.scale,v.panY);
    const panX=panAt(x,x.fraction), panY=panAt(y,y.fraction);
    if(Math.abs(panX-v.panX)>1e-6 || Math.abs(panY-v.panY)>1e-6) setState({view:{panX,panY}});
  }
  const current = getState();
  const {view,analysis,inspectedPatch,hoverDepthId,mode,rectification} = current;
  const patterns = viewingPatterns(current);
  const overlays = patterns ? {} : current.overlays;
  syncScrollbars(view,_image);
  updateCursor();
  const { scale, panX, panY, zoomBoxActive } = view;
  const dpr = window.devicePixelRatio || 1;

  if (mode !== 'DRAW_POLYLINE') _previewPolylinePt = null;
  if (mode !== 'EDIT_POINTS') {
    _previewGraduationPt = null;
    _previewGraduationNormal = null;
  }

  if (zoomBoxActive) {
    _canvas.style.cursor = 'zoom-in';
  } else if (mode) {
    _canvas.style.cursor = 'crosshair';
  } else {
    _canvas.style.cursor = '';
  }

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

  if (patterns && current.patternLayers.areaLayer) {
    const { area, marginMm } = current.pattern.settings;
    const inset = marginMm * current.pxPerCm / 10;
    _ctx.save();
    _ctx.beginPath();
    _ctx.rect(inset, inset, iw - 2*inset, ih - 2*inset);
    _ctx.clip();
    _ctx.globalAlpha = 0.23;
    if (area === 'fissure') drawLayers(maskLayers, [[analysis.fissureMask, FISSURE_COLOR]]);
    else if (area === 'ridge') drawLayers(maskLayers, [[analysis.ridgeMask, RIDGE_COLOR]]);
    else {
      _ctx.fillStyle = '#50edba';
      _ctx.fillRect(0, 0, iw, ih);
    }
    _ctx.restore();
  }
  _ctx.globalAlpha = 0.35;
  drawLayers(maskLayers, [
    [overlays.ridge && analysis.ridgeMask, RIDGE_COLOR],
    [overlays.side && analysis.sideMask, SIDE_COLOR],
    [overlays.fissures && analysis.fissureMask, FISSURE_COLOR],
  ]);
  _ctx.globalAlpha = 1;
  drawLayers(lineLayers, [
    [overlays.fissureBottoms && analysis.fissureSkeleton, FISSURE_BOTTOM_COLOR],
    [overlays.ridgeTops && analysis.ridgeSkeleton, RIDGE_TOP_COLOR],
  ]);

  _ctx.restore();

  if (inspectedPatch && (!png || !inspectedPatch.preview)) _drawSelectedPatchHighlight(inspectedPatch,scale,panX,panY);
  const depths=overlays.fissureBottoms ? analysis.fissureDepthRecords : [];
  if (depths.length) _drawDepthSubsegments(depths,hoverDepthId,scale,panX,panY);
  const commands=buildVxDrawCommands(patterns ? [] : analysis.vxRecords, !!overlays.vxSegments,
    blocksHover(mode) ? null : getState().hoverVx, view, png === true, getLanguage()==='hu'
      ? r => t('note.'+r.cls)+' '+r.kind+' #'+r.id : undefined);
  const tip=commands.findIndex(c=>c.type==='box');
  let featureNote;
  paintLayers({
    frameAndPreviews:()=>{
      if (patterns) featureNote = drawPatterns(_ctx, current, png);
      _drawGuides(iw,ih,view,mode,rectification);
      if (!png && calibrationHover != null && (mode === 'CALIB_P1' || mode === 'CALIB_P2')) {
        const point = rectification.currentLine?.points?.[calibrationHover];
        if (point) drawCalibrationTarget(point, calibrationHover, view);
      }
    },
    junctions:()=>paintVx(_ctx,tip<0?commands:commands.slice(0,tip),compact() && !png),
    depths:()=>{
      const note=r=>paintNote(_ctx,[depthNote(r)],r.projected_pt??r.click_pt,view,r.id===hoverDepthId);
      if (png || hoverDepthId == null || aim.active) return;
      const hovered=depths.find(r=>r.id===hoverDepthId);
      if(hovered) note(hovered);
    },
    patch:()=>{
      if (featureNote) paintNote(_ctx, featureNote.lines, featureNote.center, view, true);
      else if(inspectedPatch && !inspectedPatch.preview) paintNote(_ctx,patchNote(inspectedPatch),inspectedPatch.click,view,true);
    },
    tooltip:()=>{
      if (tip < 0 || aim.active) return;
      if (compact() && pointer) {
        const {x,y} = canvasToImage(...pointer);
        paintNote(_ctx, [commands[tip+1].text], [x,y], view, true);
      } else paintVx(_ctx,commands.slice(tip));
    },
  });
}

function _drawGuides(iw,ih,{scale,panX,panY,zoomBoxActive},mode,rectification) {
  // 5. Calibration scale frame if calibrated (Python: draw_scale_frame)
  _drawScaleFrame(iw, ih, scale, panX, panY);

  // 6. Rectification reference scale polylines & graduation marks (Python: draw_line_data)
  if (rectification?.lines?.length) {
    for (const line of rectification.lines) {
      _drawLineData(line, '#00e5ff', false, null, null, scale, panX, panY);
    }
  }
  if (rectification?.currentLine) {
    _drawLineData(
      rectification.currentLine,
      '#ffcc00',
      true,
      rectification.calibRef1Idx,
      rectification.calibRef2Idx,
      scale,
      panX,
      panY,
    );
  }

  // 7. Temporary polyline & rubber-band preview during DRAW_POLYLINE
  if (mode === 'DRAW_POLYLINE' && rectification?.tempPolyline?.length > 0) {
    _drawTempPolyline(rectification.tempPolyline, _previewPolylinePt, scale, panX, panY);
  }

  // 8. Interactive crop rectangle preview during CROP_DRAG
  if (mode === 'CROP_DRAG' && _cropStartPt && _cropEndPt) {
    _drawCropPreview(_cropStartPt, _cropEndPt, scale, panX, panY);
  }

  // 9. Graduation mark normal preview during EDIT_POINTS
  if (mode === 'EDIT_POINTS' && _previewGraduationPt && _previewGraduationNormal) {
    _drawGraduationPreview(_previewGraduationPt, _previewGraduationNormal, scale, panX, panY);
  }

  // 10. Box Zoom selection rectangle (canvas coordinates)
  if (zoomBoxActive && _zoomBoxStart && _zoomBoxEnd) {
    _drawZoomBox(_zoomBoxStart, _zoomBoxEnd);
  }
}

function drawLayers(cache, layers) {
  const first = layers.find(([mask]) => mask?.data);
  if (!first) return;
  const {width,height} = first[0];
  const refs = layers.map(([mask]) => mask?.data);
  if (!cache.refs || cache.refs.length !== refs.length || refs.some((ref,i) => ref !== cache.refs[i])) {
    const canvas = cache.canvas ??= document.createElement('canvas');
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return;
    const image = context.createImageData(width,height);
    const pixels = new Uint32Array(image.data.buffer);
    for (const [mask,colour] of layers) {
      if (!mask?.data) continue;
      const packed = new Uint32Array(Uint8Array.from(colour).buffer)[0];
      const data = mask.data;
      for (let i=0; i<data.length; i++) if (data[i]) pixels[i] = packed;
    }
    context.putImageData(image,0,0);
    cache.refs = refs;
  }
  _ctx.drawImage(cache.canvas,0,0);
}

const patchTints = new WeakMap();
function patchTint(patch) {
  if (patchTints.has(patch.pixels)) return patchTints.get(patch.pixels);
  const surface = document.createElement('canvas');
  surface.width = patch.bbox.w;
  surface.height = patch.bbox.h;
  const ctx = surface.getContext('2d');
  const data = ctx.createImageData(surface.width, surface.height);
  const rgba = data.data;
  for (let i = 0; i < patch.pixels.length; i++) {
    if (!patch.pixels[i]) continue;
    rgba[i*4] = 255;
    rgba[i*4+1] = 220;
    rgba[i*4+2] = 72;
    rgba[i*4+3] = 90;
  }
  ctx.putImageData(data, 0, 0);
  patchTints.set(patch.pixels, surface);
  return surface;
}

function _drawSelectedPatchHighlight(metric, scale, panX, panY) {
  const ctx = _ctx;
  ctx.save();

  if (metric.bbox) {
    const bx = panX + metric.bbox.x * scale;
    const by = panY + metric.bbox.y * scale;
    const bw = metric.bbox.w * scale;
    const bh = metric.bbox.h * scale;
    if (metric.pixels) ctx.drawImage(patchTint(metric), bx, by, bw, bh);

    ctx.strokeStyle = '#ffd740';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(bx, by, bw, bh);
    ctx.setLineDash([]);

    if (!compact()) {
      ctx.fillStyle = '#ffd740';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(`#${metric.id}`, bx, Math.max(12, by - 4));
    }
  }

  const patchLines = metric.lines;
  if (patchLines && patchLines.length > 0) {
    ctx.strokeStyle = '#ffd740';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const seg of patchLines) {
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


  for (const rec of records) {
    const subSeg = rec.sub_seg;
    if (!subSeg || subSeg.length < 2) continue;

    const isHov = rec.id === hoverDepthId;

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

    // Blue fissure bottom on top
    ctx.strokeStyle = '#40c4ff';
    ctx.lineWidth = thick;
    ctx.stroke();
  }

  ctx.restore();
}

function _drawLineData(line, color, isActive, ref1Idx, ref2Idx, scale, panX, panY) {
  const ctx = _ctx;
  ctx.save();

  if (line.polyline && line.polyline.length >= 2) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(panX + line.polyline[0][0] * scale, panY + line.polyline[0][1] * scale);
    for (let i = 1; i < line.polyline.length; i++) {
      ctx.lineTo(panX + line.polyline[i][0] * scale, panY + line.polyline[i][1] * scale);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const pts = line.points || [];
  const mobile = document.documentElement.classList.contains('compact');
  const demo = document.documentElement.classList.contains('demo-running');
  const fit = mobile && 0.9 * Math.min(_canvas.clientWidth / _image.naturalWidth, _canvas.clientHeight / _image.naturalHeight);
  let lastLabel = null;
  const spacing = (a, b) => b ? Math.hypot(a[0] - b[0], a[1] - b[1]) * scale : Infinity;
  for (let j = 0; j < pts.length; j++) {
    const qx = panX + pts[j][0] * scale;
    const qy = panY + pts[j][1] * scale;
    let ptColor = color;
    let r = 4;
    if (isActive) {
      if (j === ref1Idx) {
        ptColor = '#76ff03';
        r = 7;
      } else if (j === ref2Idx) {
        ptColor = '#ff3d00';
        r = 7;
      }
    }

    let style;
    if (mobile || demo) {
      const gap = Math.min(spacing(pts[j], pts[j - 1]), spacing(pts[j], pts[j + 1]));
      style = mobile ? graduationStyle(scale / fit, gap) : { radius: 5, font: 16 };
      r = style.radius;
      if (demo) r = Math.min(r, Math.max(1.5, gap * 0.32));
      if (j === ref1Idx || j === ref2Idx) r += 2;
    }
    ctx.beginPath();
    ctx.arc(qx, qy, r, 0, Math.PI * 2);
    ctx.fillStyle = ptColor;
    ctx.fill();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = mobile && r > 4 ? 2 : 1;
    if (!mobile || r > 5 || spacing(pts[j], pts[j - 1]) > r) ctx.stroke();

    if (mobile || demo) {
      // Preserve the exact point while making its surrounding target visible.
      if (r > 4) {
        ctx.beginPath();
        ctx.arc(qx, qy, Math.min(3, r / 3), 0, Math.PI * 2);
        ctx.fillStyle = '#15232c';
        ctx.fill();
      }
      // A dense scale may have hundreds of marks. Reveal more numbers as
      // the user zooms in, keeping the endpoints and selected marks readable.
      const last = pts.length - 1;
      const separation = style.font * (0.23 + String(j).length * 0.6);
      // In the demo overview, use round numbers until individual labels fit.
      if (demo && j !== last && j % 10 && scale < 1) continue;
      if (j !== last && j !== 0 && j !== ref1Idx && j !== ref2Idx &&
        (spacing(pts[j], lastLabel) < separation || spacing(pts[j], pts[last]) < separation)) continue;
      lastLabel = pts[j];
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold ' + style.font + 'px sans-serif';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4;
      const offset = r + style.font * 0.7;
      const labelY = qy - offset < style.font / 2 ? qy + offset : qy - offset;
      ctx.strokeText(String(j), qx, labelY);
      ctx.fillStyle = ptColor;
      ctx.fillText(String(j), qx, labelY);
      continue;
    }
    ctx.fillStyle = ptColor;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(j), qx + 9, qy - 9);
  }

  ctx.restore();
}

// Paint last so adjacent labels on a dense millimetre scale cannot cover the target.
function drawCalibrationTarget([x, y], index, { scale, panX, panY }) {
  const cx = panX + x * scale, cy = panY + y * scale;
  const ctx = _ctx;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 10, 0, 2 * Math.PI);
  ctx.strokeStyle = '#082630';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = '#46fffa';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = String(index);
  const half = Math.ceil(ctx.measureText(label).width / 2) + 7;
  const tx = Math.max(half, Math.min(_canvas.clientWidth - half, cx));
  const ty = cy < 56 ? cy + 40 : cy - 40;
  ctx.fillStyle = '#46fffa';
  ctx.fillRect(tx - half, ty - 13, 2 * half, 26);
  ctx.fillStyle = '#082630';
  ctx.fillText(label, tx, ty);
  ctx.restore();
}

function _drawTempPolyline(tempPolyline, previewPt, scale, panX, panY) {
  const ctx = _ctx;
  ctx.save();
  ctx.strokeStyle = '#ff4081';
  ctx.fillStyle = '#ff4081';
  ctx.lineWidth = 2;

  if (tempPolyline.length >= 2) {
    ctx.beginPath();
    ctx.moveTo(panX + tempPolyline[0][0] * scale, panY + tempPolyline[0][1] * scale);
    for (let i = 1; i < tempPolyline.length; i++) {
      ctx.lineTo(panX + tempPolyline[i][0] * scale, panY + tempPolyline[i][1] * scale);
    }
    ctx.stroke();
  }

  for (const pt of tempPolyline) {
    ctx.beginPath();
    ctx.arc(panX + pt[0] * scale, panY + pt[1] * scale, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  if (previewPt) {
    const last = tempPolyline[tempPolyline.length - 1];
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(panX + last[0] * scale, panY + last[1] * scale);
    ctx.lineTo(panX + previewPt[0] * scale, panY + previewPt[1] * scale);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

function _drawCropPreview(startPt, endPt, scale, panX, panY) {
  const ctx = _ctx;
  const x1 = panX + startPt[0] * scale;
  const y1 = panY + startPt[1] * scale;
  const x2 = panX + endPt[0] * scale;
  const y2 = panY + endPt[1] * scale;

  ctx.save();
  ctx.strokeStyle = '#ff1744';
  ctx.lineWidth = 3;
  ctx.setLineDash([5, 5]);
  ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
  ctx.restore();
}

function _drawGraduationPreview(markPt, markNormal, scale, panX, panY) {
  const ctx = _ctx;
  const tcx = panX + markPt[0] * scale;
  const tcy = panY + markPt[1] * scale;
  const tnx = markNormal[0];
  const tny = markNormal[1];
  const tlen = 10;

  ctx.save();
  ctx.strokeStyle = '#80deea';
  ctx.lineWidth = 2;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(tcx - tnx * tlen, tcy - tny * tlen);
  ctx.lineTo(tcx + tnx * tlen, tcy + tny * tlen);
  ctx.stroke();

  ctx.lineWidth = 1;
  ctx.setLineDash([2, 2]);
  ctx.beginPath();
  ctx.arc(tcx, tcy, 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function _drawZoomBox(startPt, endPt) {
  const ctx = _ctx;
  const [x1, y1] = startPt;
  const [x2, y2] = endPt;

  ctx.save();
  ctx.strokeStyle = '#00e5ff';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
// Coordinate conversion (Python: c2i, i2c)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Convert canvas (display) coordinates to image pixel coordinates.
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
 * Convert canvas (display) coordinates to clamped image pixel coordinates [0, w-1] x [0, h-1].
 * Exact port of Python `c2i(cx, cy)` (lines 1195–1199).
 *
 * @param {number} cx - Canvas x
 * @param {number} cy - Canvas y
 * @returns {{ x: number, y: number }} Clamped image pixel coords
 */
export function canvasToImageClamped(cx, cy) {
  const { view } = getState();
  const ix = (cx - view.panX) / view.scale;
  const iy = (cy - view.panY) / view.scale;
  if (!_image) return { x: ix, y: iy };
  const maxX = Math.max(0, _image.naturalWidth - 1);
  const maxY = Math.max(0, _image.naturalHeight - 1);
  return {
    x: Math.min(Math.max(ix, 0), maxX),
    y: Math.min(Math.max(iy, 0), maxY),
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

// ─────────────────────────────────────────────────────────────────────────────
// Scale frame overlay (Python: draw_scale_frame)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Draw a calibration scale frame and graduation marks on the canvas.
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

  if (compact()) return paintMobileScale(_ctx, iw, ih, pxPerCm, scale, panX, panY);
  const ctx = _ctx;
  const x0 = panX, y0 = panY;
  const x1 = panX + iw * scale;
  const y1 = panY + ih * scale;

  // Border rectangle
  ctx.save();
  ctx.strokeStyle = '#00e676';
  ctx.lineWidth   = 2;
  ctx.strokeRect(x0, y0, iw * scale, ih * scale);

  // Horizontal graduations (every 0.5 cm)
  const wCm = iw / pxPerCm;
  const hCm = ih / pxPerCm;
  // On narrow canvases the default fit leaves only 15–20 px for the axes.
  const shortTop = y0 < 25;
  const shortLeft = x0 < 46;
  const halfStepPx = pxPerCm * scale / 2;
  const labelStep = Math.max(1, Math.ceil(16 / halfStepPx));
  // Skip crowded marks and start at the first visible graduation. Leave room
  // for labels straddling a viewport edge.
  const stride = halfStepPx >= 3 ? 1 : 2 * labelStep;
  const first = origin => Math.max(0, Math.ceil((-48-origin)/(stride*halfStepPx))) * stride;
  const last = (origin, extent, cm) => Math.min(2*cm+0.002, (extent+48-origin)/halfStepPx);
  const endX = last(x0, ctx.canvas.width, wCm);
  const endY = last(y0, ctx.canvas.height, hCm);

  ctx.lineWidth = 1;

  for (let halfCms = first(x0); halfCms <= endX; halfCms += stride) {
    const cm      = halfCms * 0.5;
    const cx      = x0 + cm * pxPerCm * scale;
    const isCm    = halfCms % 2 === 0;
    const markLen = shortTop ? (isCm ? 4 : 2) : (isCm ? 10 : 5);
    ctx.strokeStyle = isCm ? '#00e676' : '#80deea';
    ctx.beginPath();
    ctx.moveTo(cx, y0);
    ctx.lineTo(cx, y0 - markLen);
    ctx.stroke();

    if (isCm && cm % labelStep === 0 && y0 >= 14) {
      ctx.fillStyle  = '#00e676';
      ctx.font       = 'bold 10px sans-serif';
      ctx.textAlign  = 'center';
      ctx.fillText(`${Math.round(cm)} cm`, cx, y0 - (shortTop ? 6 : 14));
    }
  }

  // Vertical graduations (every 0.5 cm)
  for (let halfCms = first(y0); halfCms <= endY; halfCms += stride) {
    const cm      = halfCms * 0.5;
    const cy      = y0 + cm * pxPerCm * scale;
    const isCm    = halfCms % 2 === 0;
    const markLen = shortLeft ? (isCm ? 4 : 2) : (isCm ? 10 : 5);
    ctx.strokeStyle = isCm ? '#00e676' : '#80deea';
    ctx.beginPath();
    ctx.moveTo(x0, cy);
    ctx.lineTo(x0 - markLen, cy);
    ctx.stroke();

    if (isCm && cm % labelStep === 0 && x0 >= 14) {
      ctx.fillStyle  = '#00e676';
      ctx.font       = 'bold 10px sans-serif';
      if (shortLeft) {
        ctx.save();
        ctx.translate(x0 - 6, cy);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = 'center';
        ctx.fillText(`${cm} cm`, 0, 0);
        ctx.restore();
      } else {
        ctx.textAlign = 'right';
        ctx.fillText(`${cm} cm`, x0 - 14, cy + 4);
      }
    }
  }

  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
// Event listeners
// ─────────────────────────────────────────────────────────────────────────────

function _attachEventListeners() {
  if (!_canvas) return;

  // Pan on ordinary scroll, zoom on trackpad pinch or Ctrl+wheel
  _canvas.addEventListener('wheel', _onWheel, { passive: false });

  // Pan on right-drag or middle-drag
  _canvas.addEventListener('mousedown',  _onMouseDown);
  _canvas.addEventListener('mousemove',  _onMouseMove);
  _canvas.addEventListener('mouseup',    _onMouseUp);
  _canvas.addEventListener('mouseleave', _onMouseLeave);

  // Keep the initiating touch on the canvas, including while its finger
  // travels past the lower edge to aim at the bottom of the photograph.
  _canvas.addEventListener('touchstart', _onTouchStart, { passive: false });
  _canvas.addEventListener('touchmove', _onTouchMove, { passive: false });
  _canvas.addEventListener('touchend', _onTouchEnd, { passive: false });
  const interrupt = () => {
    if (!gesture && !mouseAim) return;
    cancelGesture();
    dismissPointer();
  };
  document.addEventListener('touchstart', e => {
    if (e.touches.length > 1 && e.target !== _canvas) interrupt();
  }, {capture:true, passive:true});
  _canvas.addEventListener('touchcancel', interrupt);
  window.addEventListener('blur', interrupt);

  // Prevent context menu on right-click (used for pan)
  _canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

// Trackpads send a stream of small wheel deltas. Only an explicit zoom
// gesture (including the Ctrl+wheel events used by pinch) changes scale.
function _onWheel(e) {
  if (!_image) return;
  e.preventDefault();
  const rect = _canvas.getBoundingClientRect();
  if (e.ctrlKey || e.metaKey) {
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? rect.height : 1);
    _applyZoom(Math.exp(-Math.max(-100, Math.min(100, dy)) * .002), e.clientX-rect.left, e.clientY-rect.top);
    return;
  }
  dismissPointer();
  const {view} = getState();
  setState({view: scrollView(view, e, rect, _image)});
  render();
}

// ── Mouse pan (right button or middle button) ──────────────

function _attachWindowLeftDragListeners() {
  if (_windowMouseUpAttached) return;
  _windowMouseUpAttached = true;
  window.addEventListener('mousemove', _onWindowDragMove);
  window.addEventListener('mouseup', _onWindowDragUp);
}

function _detachWindowLeftDragListeners() {
  if (!_windowMouseUpAttached) return;
  _windowMouseUpAttached = false;
  window.removeEventListener('mousemove', _onWindowDragMove);
  window.removeEventListener('mouseup', _onWindowDragUp);
}

function _onWindowDragMove(e) {
  if (!_image || (!_isDraggingBoxZoom && !_isDraggingCrop)) return;
  const rect = _canvas.getBoundingClientRect();
  const cx = e.clientX - rect.left;
  const cy = e.clientY - rect.top;

  if (_isDraggingBoxZoom && _zoomBoxStart) {
    _zoomBoxEnd = [cx, cy];
    render();
    return;
  }
  if (_isDraggingCrop && getState().mode === 'CROP_DRAG') {
    const p = canvasToImageClamped(cx, cy);
    _cropEndPt = [p.x, p.y];
    render();
  }
}

function _onWindowDragUp(e) {
  if (e.button !== 0) return;
  _finishLeftDrag();
}

function _finishLeftDrag(touch = false) {
  _detachWindowLeftDragListeners();

  if (_isDraggingBoxZoom && _zoomBoxStart && _zoomBoxEnd) {
    const [x1, y1] = _zoomBoxStart;
    const [x2, y2] = _zoomBoxEnd;
    _isDraggingBoxZoom = false;
    _zoomBoxStart = null;
    _zoomBoxEnd = null;

    if (_image && _canvas) {
      const cw = _canvas.clientWidth || _canvas.width;
      const ch = _canvas.clientHeight || _canvas.height;
      const { view } = getState();
      const res = computeBoxZoomView(
        x1, y1, x2, y2, cw, ch, view,
        _image.naturalWidth, _image.naturalHeight,
      );
      if (res.applied) {
        setState({ view: { scale: res.scale, panX: res.panX, panY: res.panY, zoomBoxActive: !touch } });
      }
    }
    render();
    return true;
  }

  if (_isDraggingCrop && getState().mode === 'CROP_DRAG') {
    const startPt = _cropStartPt;
    const endPt = _cropEndPt;
    _isDraggingCrop = false;
    _cropStartPt = null;
    _cropEndPt = null;

    if (startPt && endPt && _onCropComplete) {
      _onCropComplete(startPt, endPt);
    } else {
      setState({ mode: null });
      render();
    }
    return true;
  }

  return false;
}

// Hardware mouse and stylus fallback for compact layouts.
let mouseAim = false;
function moveMouseAim(e) {
  const rect = _canvas.getBoundingClientRect();
  aim.move(e.clientX - rect.left, e.clientY - rect.top);
}
function stopMouseAim() {
  mouseAim = false;
  window.removeEventListener('mousemove', moveMouseAim);
  window.removeEventListener('mouseup', endMouseAim);
}
function endMouseAim(e) {
  if (e.button !== 0) return;
  moveMouseAim(e);
  stopMouseAim();
  aim.release();
}

function _onMouseDown(e) {
  if (!_image) return;

  if (compact() && e.button === 0 && aim.enabled && !getState().busy) {
    e.preventDefault();
    const rect = _canvas.getBoundingClientRect();
    mouseAim = true;
    aim.begin(e.clientX - rect.left, e.clientY - rect.top);
    window.addEventListener('mousemove', moveMouseAim);
    window.addEventListener('mouseup', endMouseAim);
    return;
  }
  const idle=!getState().mode && !getState().view.zoomBoxActive;
  if (e.button === 0 && !idle) {
    const rect = _canvas.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const { view, mode } = getState();

    // Box Zoom takes precedence over active modes (matching Python line 1486)
    if (view.zoomBoxActive) {
      _isDraggingBoxZoom = true;
      _zoomBoxStart = [cx, cy];
      _zoomBoxEnd = [cx, cy];
      _attachWindowLeftDragListeners();
      e.preventDefault();
      return;
    }

    if (mode === 'CROP_START') {
      const p = canvasToImageClamped(cx, cy);
      _isDraggingCrop = true;
      _cropStartPt = [p.x, p.y];
      _cropEndPt = [p.x, p.y];
      setState({ mode: 'CROP_DRAG' });
      _attachWindowLeftDragListeners();
      render();
      e.preventDefault();
      return;
    }

    if (_onLeftClick) {
      const p = mode==='INSPECT' || mode==='PATTERN' ? canvasToImage(cx,cy) : canvasToImageClamped(cx, cy);
      _onLeftClick(p.x, p.y, { previewGraduationPt: _previewGraduationPt });
    }
    return;
  }

  // Right-click (button 2) or middle-click (button 1)
  if (e.button === 2 || e.button === 1 || (e.button===0 && idle)) {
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
  if (!_image || mouseAim || (aim?.active && aim.enabled)) return;

  const rect = _canvas.getBoundingClientRect();
  const cx = e.clientX - rect.left;
  const cy = e.clientY - rect.top;
  const img = canvasToImage(cx, cy);

  touchPointer = false;
  pointer=[cx,cy];
  updateCursor();

  if (_isPanning) {
    if (Math.hypot(e.clientX - _rightDownX, e.clientY - _rightDownY) > 4) {
      _panMoved = true;
    }
    if (!_panMoved) return;
    const dx = e.clientX - _panStartX;
    const dy = e.clientY - _panStartY;
    _panStartX = e.clientX;
    _panStartY = e.clientY;

    const { view } = getState();
    setState({ view: { panX: view.panX + dx, panY: view.panY + dy } });
    render();
    return;
  }

  // Active left drags are handled by window mousemove when attached; skip duplicate work
  if (_isDraggingBoxZoom || _isDraggingCrop) {
    return;
  }

  const { mode, rectification, analysis, view } = getState();

  const hoverVx = viewingPatterns(getState()) || blocksHover(mode) ? null : findHoveredVx(analysis.vxRecords, img.x, img.y, view.scale);
  if (hoverVx !== getState().hoverVx) setState({ hoverVx });

  // Rubber-band polyline preview during DRAW_POLYLINE
  if (mode === 'DRAW_POLYLINE' && rectification?.tempPolyline?.length > 0) {
    const clamped = canvasToImageClamped(cx, cy);
    _previewPolylinePt = [clamped.x, clamped.y];
    render();
  } else {
    _previewPolylinePt = null;
  }

  // Orthogonal projection preview onto reference scale polyline during EDIT_POINTS (Python lines 1613–1625)
  if (mode === 'EDIT_POINTS' && rectification?.currentLine?.polyline?.length >= 2) {
    const clamped = canvasToImageClamped(cx, cy);
    const { projPt, dist, normal } = projectPointOnPolyline(
      rectification.currentLine.polyline,
      [clamped.x, clamped.y],
    );
    const oldPt = _previewGraduationPt;
    if (projPt && (dist * view.scale) < 35) {
      _previewGraduationPt = projPt;
      _previewGraduationNormal = normal;
    } else {
      _previewGraduationPt = null;
      _previewGraduationNormal = null;
    }
    if (oldPt?.[0] !== _previewGraduationPt?.[0] || oldPt?.[1] !== _previewGraduationPt?.[1]) {
      render();
    }
  } else if (_previewGraduationPt !== null) {
    _previewGraduationPt = null;
    _previewGraduationNormal = null;
    render();
  }


}

function _onMouseUp(e) {
  if (e.button === 0 && (_isDraggingBoxZoom || _isDraggingCrop)) {
    _finishLeftDrag();
    return;
  }

  if (_isPanning) {
    const wasRightClickNoDrag = e.button === 2 && !_panMoved;
    _isPanning = false;
    updateCursor();
    _canvas.classList.remove('panning');
    if (wasRightClickNoDrag && _onRightClick && _image) {
      const rect = _canvas.getBoundingClientRect();
      const img = canvasToImageClamped(e.clientX - rect.left, e.clientY - rect.top);
      _onRightClick(img.x, img.y, e.clientX, e.clientY);
    }
  }
}

function _onMouseLeave() {
  if (aim?.active) return;
  if (getState().hoverVx !== null) setState({ hoverVx: null });
  _isPanning = false;
  _canvas.classList.remove('panning');
  pointer=null;
  updateCursor();
  if(getState().hoverDepthId!=null) setState({hoverDepthId:null});
}

// ── Touch support ──────────────────────────────────────────

// A held touch only previews. The release sends exactly one point to the
// existing measurement tool, whether the arrow is enabled or not.
function previewTouch(position, confirmed = false) {
  touchPointer = true;
  pointer = position;
  updateCursor();
  const state = getState();
  if (state.mode === 'INSPECT' && !position && !confirmed) _onInspectHover?.(null);
}

function commitTouch(point, corner) {
  const { view, mode } = getState();
  if (view.zoomBoxActive && corner) {
    const a = imageToCanvas(...corner);
    const b = imageToCanvas(...point);
    const result = computeBoxZoomView(a.x, a.y, b.x, b.y, _canvas.clientWidth, _canvas.clientHeight,
      view, _image.naturalWidth, _image.naturalHeight);
    if (result.applied) {
      const {scale, panX, panY} = result;
      setState({view: {scale, panX, panY, zoomBoxActive:false}});
      render();
    }
  } else if (mode === 'CROP_START' && corner) {
    _onCropComplete?.(corner, point);
  } else {
    _onLeftClick?.(...point, {previewGraduationPt: mode === 'EDIT_POINTS' ? point : undefined});
  }
}

// A second finger cancels pending placement so pinching cannot add a point.
let gesture = null;

function cancelGesture() {
  gesture = null;
  if (mouseAim) stopMouseAim();
  if (!_isDraggingCrop && !_isDraggingBoxZoom) return;
  clearTransientPreviews();
  if (getState().mode === 'CROP_DRAG') setState({mode:'CROP_START'});
  render();
}

function _onTouchStart(e) {
  if (!_image) return;
  e.preventDefault();
  if (e.touches.length > 1) {
    cancelGesture();
    dismissPointer();
    // A second finger always navigates, including on guided targets.
    // Wait for a fresh single contact before accepting another point.
    if (e.touches.length !== 2) return;
  }
  const { mode, view } = getState();
  const start = touchCentre(e.touches, _canvas.getBoundingClientRect());
  gesture = {
    start, view, mode, image: _image, multi: e.touches.length > 1,
    dragged:false, box: view.zoomBoxActive || mode === 'CROP_START',
    aiming: compact() && aim.enabled && !getState().busy && e.touches.length === 1,
  };
  if (gesture.aiming) aim.begin(start.x, start.y);
}

function moveTouch(touches) {
  if (!gesture || gesture.image !== _image) return;
  const { start, view, multi, box, mode } = gesture;
  const point = touchCentre(touches, _canvas.getBoundingClientRect());
  if (gesture.aiming) {
    aim.move(point.x, point.y);
    return;
  }
  if (!multi && !gesture.dragged && Math.hypot(point.x-start.x, point.y-start.y) < 7) return;
  if (compact() && !multi && box && !getState().busy) {
    if (gesture.dragged) aim.move(point.x, point.y);
    else aim.begin(point.x, point.y, true, [start.x, start.y]);
    gesture.dragged = true;
    return;
  }
  if (!gesture.dragged) dismissPointer();
  pointer = null;
  if (getState().hoverVx != null) setState({hoverVx:null});
  if (multi || !box) {
    // Let both fingers move together without zoom jitter. Once a pinch
    // begins, follow the full change in separation through the gesture.
    if (multi && Math.abs(point.distance - start.distance) > 8) gesture.pinch = true;
    if (multi && !gesture.pinch) point.distance = start.distance;
    setState({view:gestureView(view, start, point, MIN_SCALE, MAX_SCALE)});
  } else if (view.zoomBoxActive) {
    _isDraggingBoxZoom = true;
    _zoomBoxStart = [start.x,start.y];
    _zoomBoxEnd = [point.x,point.y];
  } else if (mode === 'CROP_START') {
    const a = canvasToImageClamped(start.x,start.y);
    const b = canvasToImageClamped(point.x,point.y);
    _isDraggingCrop = true;
    _cropStartPt = [a.x,a.y];
    _cropEndPt = [b.x,b.y];
    if (!gesture.dragged) setState({mode:'CROP_DRAG'});
  }
  gesture.dragged = true;
  render();
}

function _onTouchMove(e) {
  if (!gesture) return;
  e.preventDefault();
  moveTouch(e.touches);
}

function _onTouchEnd(e) {
  if (!gesture) return;
  e.preventDefault();
  // Ignore remaining fingers after a pinch until the next fresh gesture.
  if (gesture.multi || gesture.image !== _image) {
    gesture = null;
    return;
  }
  moveTouch(e.changedTouches);
  if (!gesture) return;
  const { dragged, box, mode, aiming } = gesture;
  gesture = null;
  if (dragged && !compact()) {
    if (box) _finishLeftDrag(true);
    return;
  }
  if (mode !== getState().mode || getState().busy) return;
  const {x,y} = touchCentre(e.changedTouches, _canvas.getBoundingClientRect());
  if (compact()) {
    if (dragged && !box) return;
    if (!aiming && !dragged) aim.begin(x, y, true);
    aim.release();
    return;
  }
  if (box) return;
  touchPointer = true;
  pointer = [x,y];
  updateCursor();
  const point = canvasToImage(x,y);
  const state = getState();
  if (!mode) {
    const hoverVx = viewingPatterns(state) ? null : findHoveredVx(state.analysis.vxRecords, point.x, point.y, state.view.scale);
    if (hoverVx !== state.hoverVx) setState({hoverVx});
    return;
  }
  if (mode !== 'INSPECT' && (point.x<0 || point.y<0 || point.x>=_image.naturalWidth || point.y>=_image.naturalHeight)) return;
  // A touch has no prior mousemove to compute the projection onto the reference scale.
  let previewGraduationPt;
  if (mode === 'EDIT_POINTS') {
    _previewGraduationPt = null;
    const line = state.rectification.currentLine?.polyline;
    if (line?.length >= 2) {
      const {projPt,dist} = projectPointOnPolyline(line, [point.x, point.y]);
      if (dist * state.view.scale < 35) previewGraduationPt = projPt;
    }
  }
  _onLeftClick?.(point.x, point.y, {previewGraduationPt});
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
  dismissPointer();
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

  let width = wrapper.clientWidth, height = wrapper.clientHeight;
  const observer = new ResizeObserver(() => {
    const oldWidth = width, oldHeight = height;
    const resized = width !== wrapper.clientWidth || height !== wrapper.clientHeight;
    width = wrapper.clientWidth;
    height = wrapper.clientHeight;
    _syncCanvasSize();
    if (_image && resized && document.documentElement.classList.contains('compact')) {
      cancelGesture();
      dismissPointer();
      pointer = null;
      const { view, rectification } = getState();
      const oldFit = 0.9 * Math.min(oldWidth / _image.naturalWidth, oldHeight / _image.naturalHeight);
      // Changing edit modes can change the controls' height. Keep a magnified
      // scale centred instead of fitting the entire image again.
      if (rectification.currentLine && view.scale > oldFit * 1.01 && oldFit > 0) {
        setState({view: {panX: view.panX + (width - oldWidth) / 2, panY: view.panY + (height - oldHeight) / 2}});
        render();
      } else resetView();
    } else if (_image) render();
    else syncScrollbars(getState().view,null);
  });

  observer.observe(wrapper);
}
