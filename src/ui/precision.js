import { t, onLanguageChange } from '../i18n/index.js';
import { projectPointOnPolyline } from '../algorithms/geometry.js';
import { getNearestPointIndex } from '../algorithms/rectification.js';
import { computeInteractiveCropRect } from '../image/cropUtils.js';
import { getState } from '../state/AppState.js';
import { patchInput } from './patch.js';

const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const screen = ([x, y], view) => [view.panX + x * view.scale, view.panY + y * view.scale];

// All distances here are CSS pixels. Prefer an offset below the point unless
// the finger would leave the canvas. Freeze the direction throughout a drag.
export function gripOffset([x, y], width, height) {
  const horizontal = x < width / 2 ? 1 : -1;
  const vertical = height - y >= 118 || y < height / 2 ? 1 : -1;
  const dy = vertical * clamp((vertical > 0 ? height - y : y) - 36, 0, 84);
  const dx = horizontal * Math.sqrt(106 ** 2 - dy ** 2);
  return [clamp(x + dx, 36, width - 36) - x, clamp(y + dy, 36, height - 36) - y];
}

// Small adjustments move the tip at one third speed. For a longer motion
// keep the grip within the finger pad so the user can still reach the edges.
export function fineMotion(dx, dy) {
  const gain = Math.max(1 / 3, 1 - 20 / (Math.hypot(dx, dy) || 1));
  return [dx * gain, dy * gain];
}

// The ring, enabled action and committed point must all refer to the same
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
    // Practice tracing accepts the actual adjusted point near the printed
    // division. Calibration, like the real tool, selects an existing mark.
    if (mode === 'DRAW_POLYLINE') {
      return distance <= Math.min(20, 45 * scale)
        ? { point, label: 'phone.place' }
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
  const label = { DRAW_POLYLINE: 'phone.place', INSPECT: 'phone.measure', ADD_DEPTH: 'phone.enterDepth' }[
    mode
  ];
  return { point, label: label || 'phone.done' };
}

// The arrow is a separate DOM layer, so a pending operation cannot be drawn
// into an exported image. Only the confirmation button invokes the tool.
export function initPrecisionPointer(canvas, { removing = () => false, preview, commit }) {
  const byId = (id) => document.getElementById(id);
  const pointer = byId('touch-pointer');
  const arrow = byId('pointer-arrow');
  const box = byId('pointer-box');
  const origin = byId('pointer-origin');
  const grip = byId('pointer-grip');
  const tools = byId('pointer-tools');
  const help = byId('pointer-help');
  const apply = byId('pointer-apply');
  const cancel = byId('pointer-cancel');
  const actions = byId('canvas-actions');
  let raw, target, drag, guided, corner, offset;
  let reading = '';

  function updateHint() {
    const hint = target.reason ? t(target.reason) : reading || t('phone.aim');
    if (help.textContent !== hint) help.textContent = hint;
    help.classList.toggle('reading', !!reading && !target.reason);
  }

  function setCorner(point) {
    corner = point;
    origin.hidden = false;
    const [x, y] = screen(point, getState().view);
    origin.style.left = x + 'px';
    origin.style.top = y + 'px';
  }

  function draw() {
    const state = getState();
    const { view } = state;
    target = resolveTip(raw, state, removing(), corner, guided?.point);
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    let [x, y] = screen(target.point, view);
    // At high zoom a nearby mark can be outside the visible photo. Never
    // confirm a selection that the user cannot see under the ring.
    if (x < -0.01 || y < -0.01 || x > width + 0.01 || y > height + 0.01) {
      [x, y] = raw;
      target.reason = target.mark != null ? 'phone.aimMark' : 'phone.aimScale';
    }
    // Keep the grip on the same side across small adjustments, even if the
    // tip crosses the centre of the photo. Reorient only when space runs out.
    if (
      !offset ||
      (!drag &&
        (x + offset[0] < 34 ||
          x + offset[0] > width - 34 ||
          y + offset[1] < 34 ||
          y + offset[1] > height - 34))
    ) {
      offset = gripOffset([x, y], width, height);
    }
    const gx = clamp(x + offset[0], 36, width - 36);
    const gy = clamp(y + offset[1], 36, height - 36);
    grip.style.left = gx + 'px';
    grip.style.top = gy + 'px';
    const angle = Math.atan2(gy - y, gx - x);
    const ax = Math.cos(angle),
      ay = Math.sin(angle);
    // Negative space at the exact tip keeps the underlying photo visible.
    const tip = (along, across) => x + along * ax - across * ay + ' ' + (y + along * ay + across * ax);
    const path =
      'M' + gx + ' ' + gy + 'L' + tip(10, 0) + 'M' + tip(34, 14) + 'L' + tip(10, 0) + 'L' + tip(34, -14);
    for (const arm of arrow.querySelectorAll('path')) arm.setAttribute('d', path);
    for (const ring of arrow.querySelectorAll('circle')) {
      ring.setAttribute('cx', x);
      ring.setAttribute('cy', y);
    }
    const trace = state.mode === 'DRAW_POLYLINE' && state.rectification.tempPolyline.at(-1);
    const segment = arrow.querySelector('line');
    segment.style.display = trace ? '' : 'none';
    if (trace) {
      const [x1, y1] = screen(trace, view);
      segment.setAttribute('x1', x1);
      segment.setAttribute('y1', y1);
      segment.setAttribute('x2', x);
      segment.setAttribute('y2', y);
    }
    if (corner) {
      const [x0, y0] = screen(corner, view);
      Object.assign(box.style, {
        left: Math.min(x, x0) + 'px',
        top: Math.min(y, y0) + 'px',
        width: Math.abs(x - x0) + 'px',
        height: Math.abs(y - y0) + 'px',
      });
    }
    box.hidden = !corner;
    apply.disabled = !!target.reason;
    const label = target.reason
      ? t('phone.adjust')
      : '✓ ' + t(target.label) + (target.mark == null ? '' : ' ' + target.mark);
    if (apply.textContent !== label) apply.textContent = label;
    updateHint();
    tools.classList.toggle('deleting', removing());
    pointer.classList.toggle('invalid', !!target.reason);
    preview([x, y]);
  }

  function show(x, y, start) {
    if (start && !corner) setCorner(resolveTip(start, getState()).point);
    pointer.classList.remove('waiting');
    raw = [x, y];
    offset = drag = null;
    pointer.hidden = tools.hidden = false;
    actions.scrollTop = 0;
    draw();
  }

  function clear(confirmedPoint = null) {
    if (!raw && !corner) return;
    raw = drag = corner = target = null;
    reading = '';
    pointer.hidden = tools.hidden = origin.hidden = box.hidden = true;
    preview(null, !!confirmedPoint);
    guided?.resolve(confirmedPoint);
    guided = null;
  }

  function confirm() {
    if (!raw || drag || target.reason || getState().busy) return;
    const { mode, view } = getState();
    const { point } = target;
    if (!corner && (mode === 'CROP_START' || view.zoomBoxActive)) {
      setCorner(point);
      raw = target = null;
      pointer.classList.add('waiting');
      preview(null);
      apply.disabled = true;
      apply.textContent = t('phone.opposite');
      help.textContent = t('phone.tapOther');
      return;
    }
    const start = corner;
    const practice = !!guided;
    clear(point);
    if (!practice && (mode || view.zoomBoxActive)) commit(point, start);
  }

  // A fast grip drag can start a native fling that consumes the very next
  // tap on Confirm. Handle this gesture exclusively through pointer capture.
  grip.addEventListener(
    'touchstart',
    (event) => {
      if (event.cancelable) event.preventDefault();
    },
    { passive: false },
  );
  grip.onpointerdown = (event) => {
    if (drag || !raw || event.button !== 0) return;
    event.preventDefault();
    grip.setPointerCapture(event.pointerId);
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      raw: target.reason ? raw : screen(target.point, getState().view),
    };
  };
  grip.onpointermove = (event) => {
    if (event.pointerId !== drag?.id) return;
    const [dx, dy] = fineMotion(event.clientX - drag.x, event.clientY - drag.y);
    raw = [
      clamp(drag.raw[0] + dx, 0, canvas.clientWidth - 1),
      clamp(drag.raw[1] + dy, 0, canvas.clientHeight - 1),
    ];
    draw();
  };
  grip.onlostpointercapture = (event) => {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    draw();
  };
  grip.onkeydown = (event) => {
    const delta = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.key];
    if (!delta || !raw) return;
    event.preventDefault();
    raw = [
      clamp(raw[0] + delta[0], 0, canvas.clientWidth - 1),
      clamp(raw[1] + delta[1], 0, canvas.clientHeight - 1),
    ];
    draw();
  };
  grip.onclick = () => apply.focus({ preventScroll: true });
  cancel.onclick = () => clear();
  apply.onclick = confirm;
  onLanguageChange(() => {
    grip.setAttribute('aria-label', t('phone.grip'));
    cancel.setAttribute('aria-label', t('phone.dismiss'));
    if (raw) draw();
    else if (corner) {
      apply.textContent = t('phone.opposite');
      help.textContent = t('phone.tapOther');
    }
  });
  return {
    show,
    get active() {
      return !!raw || !!corner;
    },
    setReading(value) {
      if (!raw || value === reading) return;
      reading = value;
      updateHint();
    },
    dismiss: () => clear(),
    practice(point) {
      return new Promise((resolve) => {
        guided = { point, resolve };
        show(...screen(point, getState().view));
      });
    },
  };
}
