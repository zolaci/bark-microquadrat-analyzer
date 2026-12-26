import { getState, subscribe } from '../state/AppState.js';
import { t, onLanguageChange } from '../i18n/index.js';
import { nextStep, updateGuide } from './guide.js';

export function mobileHint(state, removing = false) {
  if (state.busy || state.batch) return nextStep(state);
  if (state.view.zoomBoxActive) return 'guide.zoom';
  if (state.mode === 'EDIT_POINTS') return removing ? 'phone.removeHint' : 'phone.addHint';
  const hints = {
    DRAW_POLYLINE: 'phone.scale',
    INSPECT: 'phone.inspect',
    ADD_DEPTH: 'phone.depth',
    CALIB_P1: 'phone.first',
    CALIB_P2: 'phone.second',
    CROP_START: 'guide.crop',
    CROP_DRAG: 'guide.crop',
  };
  if (hints[state.mode]) return hints[state.mode];
  if (state.hoverDepthId != null) return 'phone.reading';
  if (!state.pxPerCm) {
    const { lines = [], currentLine } = state.rectification ?? {};
    if (lines.length >= 2) return 'guide.rectify';
    if (currentLine) return 'phone.calibrate';
    if (lines.length) return 'guide.bottom';
  }
  if (state.analysis?.status === 'zero_detected') return 'guide.zero';
  if (state.analysis?.fissureMask) return 'phone.complete';
  return state.pxPerCm ? 'phone.analyze' : 'phone.rectify';
}

// Horizontal gestures move across the tabs in their visual order. A zoomed
// image, range slider, active measurement or pinch keeps its own gestures.
export function swipeDestination(page, dx, dy) {
  const pages = ['image', 'workflow', 'results'];
  if (Math.abs(dx) < 60 || Math.abs(dx) <= Math.abs(dy) * 1.6) return null;
  return pages[pages.indexOf(page) - Math.sign(dx)] ?? null;
}

export const compactLayout = () => matchMedia(
  '(max-width: 1000px), (max-height: 580px), (pointer: coarse) and (max-width: 1366px)',
);

let removing = false;
export const removeGraduationActive = () => removing;

export function initMobile({ resetView, cancel, zoom, finish, removeDepth }) {
  const root = document.documentElement;
  const compact = compactLayout();
  const nav = document.getElementById('phone-nav');
  const tabs = [...nav.querySelectorAll('button')];
  const control = (key) => document.getElementById('touch-' + key);
  let previous = getState();
  const swipeHint = document.getElementById('swipe-hint');
  let swipe;
  const cancelSwipe = () => {
    swipe = null;
  };
  document.addEventListener(
    'touchstart',
    (event) => {
      cancelSwipe();
      const state = getState();
      if (
        !compact.matches ||
        !event.target.closest('#app-layout,#phone-nav') ||
        event.touches.length !== 1 ||
        nav.inert ||
        (root.classList.contains('demo-running') && !root.classList.contains('demo-swipe')) ||
        state.mode ||
        state.view.zoomBoxActive ||
        event.target.closest('input,select,textarea,.modal-overlay,dialog')
      )
        return;
      const canvas = event.target.id === 'main-canvas';
      if (
        canvas &&
        (!state.imageInfo ||
          state.view.scale * state.imageInfo.width > event.target.clientWidth ||
          state.view.scale * state.imageInfo.height > event.target.clientHeight)
      )
        return;
      const { clientX, clientY } = event.touches[0];
      swipe = { x: clientX, y: clientY, canvas, page: root.dataset.page };
    },
    { capture: true, passive: true },
  );
  document.addEventListener('touchcancel', cancelSwipe);
  document.addEventListener(
    'touchend',
    (event) => {
      if (!swipe || event.touches.length) return;
      const { page, x, y, canvas } = swipe;
      cancelSwipe();
      const touch = event.changedTouches[0];
      const dest = swipeDestination(page, touch.clientX - x, touch.clientY - y);
      if (!dest || page !== root.dataset.page || nav.inert) return;
      if (event.cancelable) event.preventDefault();
      if (canvas) resetView();
      select(dest);
      if (dest === 'workflow' && getState().pxPerCm) {
        const section = document.querySelector('[data-section="analysis"]');
        section.querySelector('[aria-expanded=false]')?.click();
        section.scrollIntoView({ block: 'start' });
      }
    },
    { passive: false },
  );

  function select(page) {
    root.dataset.page = page;
    if (page !== 'image') swipeHint.hidden = true;
    for (const tab of tabs) {
      const current = tab.dataset.page === page;
      tab.setAttribute('aria-pressed', String(current));
      // Leave the canvas laid out behind the current panel for accurate fitting and PNG export.
      const pane = document.getElementById(tab.getAttribute('aria-controls'));
      if (compact.matches && !current) pane.setAttribute('aria-hidden', 'true');
      else pane.removeAttribute('aria-hidden');
    }
  }

  for (const tab of tabs) tab.onclick = () => select(tab.dataset.page);
  document.getElementById('tools').addEventListener('click', (event) => {
    if (compact.matches && event.target.closest('#tool-zoomIn,#tool-zoomOut,#tool-inspect')) select('image');
  });
  control('fit').onclick = resetView;
  control('zoom').onclick = zoom;
  control('done').onclick = cancel;
  control('finish').onclick = finish;
  control('graduations').onclick = () => {
    removing = !removing;
    sync(getState());
  };
  control('delete').onclick = () => {
    if (getState().hoverDepthId != null && confirm(t('phone.confirmDelete'))) removeDepth();
  };

  function sync(state) {
    const prev = previous;
    previous = state;
    if (!compact.matches || state.mode !== 'EDIT_POINTS') removing = false;
    if (!compact.matches) return;
    if (state.batch) {
      if (state.batch.phase !== prev.batch?.phase) select('workflow');
    } else if (
      state.image &&
      (state.image !== prev.image ||
        (state.mode && state.mode !== prev.mode) ||
        (state.busy && !prev.busy) ||
        (state.view.zoomBoxActive && !prev.view.zoomBoxActive))
    ) {
      select('image');
    } else if (!state.image && prev.image) {
      select('workflow');
    }
    const active = state.mode || state.view.zoomBoxActive;
    if (active || state.busy || state.batch || !state.image) swipeHint.hidden = true;
    else if (state.image !== prev.image) swipeHint.hidden = false;
    control('fit').hidden = !state.image || !!state.busy;
    control('zoom').hidden = !state.image || !!active || !!state.busy || state.hoverDepthId != null;
    control('finish').hidden = state.mode !== 'DRAW_POLYLINE' || state.busy;
    control('finish').disabled = state.rectification.tempPolyline.length < 2;
    control('graduations').hidden = state.mode !== 'EDIT_POINTS';
    control('graduations').setAttribute('aria-pressed', String(removing));
    control('delete').hidden = !!active || state.hoverDepthId == null || state.busy;
    control('done').hidden = !active || state.busy;
    const done = t(
      ['DRAW_POLYLINE', 'CROP_START', 'CROP_DRAG', 'CALIB_P1', 'CALIB_P2'].includes(state.mode)
        ? 'modal.cancel'
        : 'phone.done',
    );
    if (control('done').textContent !== done) control('done').textContent = done;
    const key = mobileHint(state, removing);
    const guide = control('guide');
    const progress = state.busy && state.progress?.percent ? ' · ' + state.progress.percent + '%' : '';
    const hint = state.image && key ? t(key, state.batch) + progress : '';
    if (guide.textContent !== hint) guide.textContent = hint;
    root.classList.toggle('has-picture', !!state.image);
  }

  function layout() {
    root.classList.toggle('compact', compact.matches);
    const state = getState();
    select(state.image && !state.batch ? 'image' : 'workflow');
    sync(state);
    updateGuide(state);
  }
  compact.addEventListener('change', layout);
  layout();
  subscribe(sync);
  onLanguageChange(() => {
    nav.setAttribute('aria-label', t('phone.nav'));
    sync(getState());
  });
}
