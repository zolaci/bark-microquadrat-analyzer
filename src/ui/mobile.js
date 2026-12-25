import { getState, subscribe } from '../state/AppState.js';
import { t, onLanguageChange } from '../i18n/index.js';
import { nextStep, updateGuide } from './guide.js';

export function mobileHint(state, removing = false) {
  if (state.busy || state.batch) return nextStep(state);
  if (state.view.zoomBoxActive) return 'guide.zoom';
  if (state.mode === 'EDIT_POINTS') return removing ? 'phone.removeHint' : 'phone.addHint';
  const hints = {
    DRAW_POLYLINE: 'phone.ruler',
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

let removing = false;
export const removeTickActive = () => removing;

export function initMobile({ resetView, cancel, zoom, finish, removeDepth }) {
  const root = document.documentElement;
  const compact = matchMedia(
    '(max-width: 1000px), (max-height: 580px), (pointer: coarse) and (max-width: 1366px)',
  );
  const nav = document.getElementById('phone-nav');
  const tabs = [...nav.querySelectorAll('button')];
  const control = (key) => document.getElementById('touch-' + key);
  let previous = getState();

  function select(page) {
    root.dataset.page = page;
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
  control('ticks').onclick = () => {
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
    control('fit').hidden = !state.image || !!state.busy;
    control('zoom').hidden = !state.image || !!active || !!state.busy || state.hoverDepthId != null;
    control('finish').hidden = state.mode !== 'DRAW_POLYLINE' || state.busy;
    control('finish').disabled = state.rectification.tempPolyline.length < 2;
    control('ticks').hidden = state.mode !== 'EDIT_POINTS';
    control('ticks').setAttribute('aria-pressed', String(removing));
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
