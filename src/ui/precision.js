import { t, onLanguageChange } from '../i18n/index.js';
import { projectPointOnPolyline } from '../algorithms/geometry.js';
import { getNearestPointIndex } from '../algorithms/rectification.js';
import { computeInteractiveCropRect } from '../image/cropUtils.js';
import { getState } from '../state/AppState.js';
import { patchInput } from './patch.js';

const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const screen = ([x, y], view) => [view.panX + x * view.scale, view.panY + y * view.scale];

// The gap is in CSS pixels, independent of photo zoom and pixel density.
export const arrowLift = (height) => clamp(Math.round(height * 0.46), 80, 148);

// The reticle, preview and committed point must all refer to the same
// image coordinate, including when a mark is projected or snapped.
export function resolveTip([x, y], state, removing, corner, guided) {
  const { mode, view, imageInfo, rectification } = state;
  const { scale, panX, panY, zoomBoxActive } = view;
  const box = mode === 'CROP_START' || zoomBoxActive;
  const point = [(x - panX) / scale, (y - panY) / scale];
  const invalid = (reason) => ({ point, reason });
  if (guided) {
    const [tx, ty] = screen(guided, view);
    const distance = Math.hypot(x - tx, y - ty);
    // At overview zoom a few screen pixels span several short divisions.
    // Snap only the guided trace, leaving free tracing and editing precise.
    if (mode === 'DRAW_POLYLINE') {
      return distance <= Math.min(20, 45 * scale)
        ? { point: guided, label: 'phone.place' }
        : invalid('phone.aimTarget');
    }
    if (distance > 24) return invalid('phone.aimTarget');
  }
  if (box) {
    point[0] = clamp(point[0], 0, imageInfo.width);
    point[1] = clamp(point[1], 0, imageInfo.height);
    if (!corner) return { point, label: 'phone.corner' };
    const valid = zoomBoxActive
      ? Math.abs(point[0] - corner[0]) * scale > 15 && Math.abs(point[1] - corner[1]) * scale > 15
      : computeInteractiveCropRect(corner, point, imageInfo.width, imageInfo.height).valid;
    if (!valid) return invalid('phone.widen');
    return { point, label: zoomBoxActive ? 'phone.zoom' : 'phone.crop' };
  }
  const line = rectification.currentLine;
  if (mode === 'EDIT_POINTS' && !removing) {
    if (!line?.polyline?.length) return invalid('phone.aimScale');
    const { projPt, dist } = projectPointOnPolyline(line.polyline, point);
    if (!projPt || dist * scale >= 35) return invalid('phone.aimScale');
    return { point: projPt, label: 'phone.addMark' };
  }
  if (mode === 'EDIT_POINTS' || mode === 'CALIB_P1' || mode === 'CALIB_P2') {
    const mark = getNearestPointIndex(line?.points, point, scale);
    if (mark == null) return invalid('phone.aimMark');
    if (guided && (line.points[mark][0] !== guided[0] || line.points[mark][1] !== guided[1]))
      return invalid('phone.aimTarget');
    if (mode === 'CALIB_P2' && mark === rectification.calibRef1Idx) return invalid('phone.differentMark');
    return { point: line.points[mark], mark, label: removing ? 'phone.deleteMark' : 'phone.selectMark' };
  }
  if (point[0] < 0 || point[0] >= imageInfo.width || point[1] < 0 || point[1] >= imageInfo.height)
    return invalid('phone.aimImage');
  if (mode === 'INSPECT' && state.analysis && !patchInput(state.analysis, point, state.pxPerCm))
    return invalid('phone.aimPatch');
  const label = { DRAW_POLYLINE: 'phone.place', INSPECT: 'phone.measure', ADD_DEPTH: 'phone.enterDepth',
    PATTERN: state.patternEdit?.tool === 'review' ? 'pattern.pick' : 'phone.place' }[
    mode
  ];
  return { point, label: label || 'phone.done' };
}

// SVG is kept outside the analysis canvas and never appears in an export.
// A gesture owns one target. Only release() may commit a selection.
export function initPrecisionPointer(canvas, { removing = () => false, preview, commit }) {
  const byId = (id) => document.getElementById(id);
  const root = document.documentElement;
  const toggle = byId('tool-pointer');
  const pointer = byId('touch-pointer');
  const tip = byId('pointer-tip');
  const nib = byId('pointer-nib');
  const segment = byId('pointer-arrow').querySelector('line');
  const box = byId('pointer-box');
  const origin = byId('pointer-origin');
  const tools = byId('pointer-tools');
  const help = byId('pointer-help');
  const actions = byId('canvas-actions');
  let guided,
    target,
    corner,
    lift = 0,
    belowCanvasGain = 0,
    selected = false;
  let reading = '',
    message = '';

  function hint() {
    let label = message ? t(message) : reading;
    if (target?.reason) label = t(target.reason);
    else if (target && (getState().mode || getState().view.zoomBoxActive)) {
      label = t(target.label) + (target.mark == null ? '' : ' ' + target.mark);
    } else if (corner) label = t('phone.opposite');
    else if (!label && target) label = t('phone.aim');
    if (help.textContent !== label) help.textContent = label;
    help.classList.toggle('reading', !!reading && !target?.reason);
    tools.hidden = !label;
  }

  function setCorner(point) {
    corner = point;
    const [x, y] = screen(point, getState().view);
    origin.hidden = false;
    origin.style.left = x + 'px';
    origin.style.top = y + 'px';
  }

  function move(x, y) {
    const state = getState();
    // Keep motion one-to-one on the canvas. In landscape the space below it
    // can be shorter than the arrow. Use that space to reach the last row.
    const raw = [x, y - lift + Math.max(0, y - canvas.clientHeight) * belowCanvasGain];
    target = resolveTip(raw, state, removing(), corner, guided?.point);
    let [tx, ty] = screen(target.point, state.view);
    // A snapped mark can be outside the visible part of a magnified image.
    const outside = (x, y) =>
      x < -0.01 || x > canvas.clientWidth + 0.01 || y < -0.01 || y > canvas.clientHeight + 0.01;
    if ((lift && outside(...raw)) || outside(tx, ty)) {
      target.reason = 'phone.aimImage';
      tx = clamp(raw[0], 0, canvas.clientWidth);
      ty = clamp(raw[1], 0, canvas.clientHeight);
    }
    tip.setAttribute('transform', 'translate(' + tx + ' ' + ty + ')');
    pointer.classList.toggle('invalid', !!target.reason);
    const trace = state.mode === 'DRAW_POLYLINE' && state.rectification.tempPolyline.at(-1);
    segment.style.display = trace ? '' : 'none';
    if (trace) {
      const [x1, y1] = screen(trace, state.view);
      segment.setAttribute('x1', x1);
      segment.setAttribute('y1', y1);
      segment.setAttribute('x2', tx);
      segment.setAttribute('y2', ty);
    }
    if (corner) {
      const [x0, y0] = screen(corner, state.view);
      Object.assign(box.style, {
        left: Math.min(tx, x0) + 'px',
        top: Math.min(ty, y0) + 'px',
        width: Math.abs(tx - x0) + 'px',
        height: Math.abs(ty - y0) + 'px',
      });
    }
    box.hidden = !corner;
    hint();
    preview(target.reason ? null : [tx, ty]);
  }

  function begin(x, y, direct = false, start) {
    selected = false;
    message = reading = '';
    lift = direct ? 0 : arrowLift(canvas.clientHeight);
    belowCanvasGain = 0;
    if (lift) {
      const clearance = Math.max(64, window.innerHeight - canvas.getBoundingClientRect().bottom - 14);
      belowCanvasGain = Math.max(0, lift / clearance - 1);
      // Shorten only the shaft on small screens. Keep the head and sight full size.
      const end = lift - 14;
      nib.setAttribute('d', `M0 10 -21 58 -6 51 -4 ${end} q4 7 8 0 L6 51 21 58 Z`);
    }
    if (start && !corner) setCorner(resolveTip(start, getState()).point);
    pointer.hidden = false;
    pointer.classList.toggle('direct', direct);
    pointer.classList.toggle('deleting', removing());
    pointer.classList.remove('waiting');
    actions.scrollTop = 0;
    move(x, y);
  }

  function clear(confirmed = false) {
    if (target || selected || corner) preview(null, confirmed);
    selected = false;
    target = corner = null;
    message = reading = '';
    pointer.hidden = tools.hidden = origin.hidden = box.hidden = true;
  }

  function release() {
    if (!target || getState().busy) return clear();
    const { point, reason } = target;
    const { mode, view } = getState();
    if (reason) {
      target = null;
      message = reason;
      box.hidden = true;
      pointer.hidden = !corner;
      pointer.classList.add('waiting');
      preview(null);
      hint();
      return;
    }
    if (!corner && (mode === 'CROP_START' || view.zoomBoxActive)) {
      setCorner(point);
      target = null;
      pointer.classList.add('waiting');
      preview(null);
      hint();
      return;
    }
    if (!mode && !view.zoomBoxActive) {
      // Coordinates, depth and junction readouts outlive the finger. The
      // next touch, zoom, tab change or tool change clears the selection.
      target = null;
      selected = true;
      pointer.hidden = true;
      hint();
      return;
    }
    const start = corner;
    clear(true);
    if (guided) {
      const { resolve } = guided;
      guided = null;
      resolve(point);
    } else commit(point, start);
  }

  onLanguageChange(hint);
  return {
    begin,
    move,
    release,
    get active() {
      return !!target || !!corner || selected;
    },
    get enabled() {
      return root.classList.contains('arrow-active');
    },
    get guided() {
      return !!guided;
    },
    toggle() {
      clear();
      const on = root.classList.toggle('arrow-active');
      toggle.setAttribute('aria-pressed', String(on));
      actions.scrollTop = 0;
    },
    setReading(value) {
      if ((!target && !selected) || reading === value) return;
      reading = value;
      hint();
    },
    dismiss: () => clear(),
    practice(point) {
      return new Promise((resolve) => {
        guided = { point, resolve };
      });
    },
  };
}
