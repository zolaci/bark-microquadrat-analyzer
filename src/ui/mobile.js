import { initMobileSliders, sliderGesture } from './mobileSliders.js';
import { getState, subscribe } from '../state/AppState.js';
import { t, onLanguageChange } from '../i18n/index.js';
import { instruction, nextStep, updateGuide } from './guide.js';

export function mobileHint(state, removing = false) {
  if (state.busy || state.batch) return nextStep(state);
  if (state.view.zoomBoxActive) return 'guide.zoom';
  if (state.mode === 'PATTERN' || (state.pattern && !state.mode)) return nextStep(state);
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
// image, active measurement or pinch keeps its own gestures.
export function swipeDestination(page, dx, dy) {
  const pages = ['workflow', 'image', 'results'];
  if (Math.abs(dx) < 60 || Math.abs(dx) <= Math.abs(dy) * 1.6) return null;
  return pages[pages.indexOf(page) - Math.sign(dx)] ?? null;
}

export const compactLayout = () => matchMedia(
  '(max-width: 1000px), (max-height: 580px), (pointer: coarse) and (max-width: 1366px)',
);

let removing = false;
export const removeGraduationActive = () => removing;

// Keep one copy of each live section. On Image both sit in the scrollable
// space below the photo. The fixed shortcuts reveal a section without
// dismissing its neighbour. Other pages use a popover for status only.
function initDock() {
  const dock = document.getElementById('phone-dock');
  const status = document.getElementById('phone-status');
  const layers = document.getElementById('phone-overlays');
  const details = document.getElementById('phone-details');
  const results = document.getElementById('right-panel');
  const actions = document.getElementById('canvas-actions');
  const system = results.querySelector('[data-section="system-status"]');
  const overlays = results.querySelector('[data-section="view-overlays"]');
  const engine = system.querySelector('.engine-status-label');
  const progress = document.getElementById('phone-progress');
  const track = document.getElementById('phone-track');
  const processing = document.getElementById('analysis-progress-wrap');
  const systemBody = system.querySelector('.section-body');
  let enabled = false;

  function popover(show) {
    details.hidden = !show;
    status.setAttribute('aria-expanded', String(show));
    if (show) details.scrollTop = 0;
  }
  function sectionTop(section) {
    const offset = section.getBoundingClientRect().top - actions.getBoundingClientRect().top;
    return Math.min(actions.scrollHeight - actions.clientHeight, actions.scrollTop + offset);
  }
  const atSection = section => Math.abs(sectionTop(section) - actions.scrollTop) < 2;
  function reveal(section) {
    actions.scrollTop = atSection(section) ? 0 : sectionTop(section);
  }
  actions.addEventListener('scroll', () => {
    if (details.parentElement !== actions) return;
    status.classList.toggle('at-section', atSection(system));
    layers.classList.toggle('at-section', atSection(overlays));
  });
  status.onclick = () => details.parentElement === actions ? reveal(system) : popover(details.hidden);
  layers.onclick = () => reveal(overlays);
  document.addEventListener('pointerdown', event => {
    if (details.parentElement === dock && !details.hidden && !dock.contains(event.target)) popover(false);
  });
  document.addEventListener('keydown', event => {
    if (details.parentElement !== dock || details.hidden || event.key !== 'Escape') return;
    event.stopImmediatePropagation();
    status.focus();
    popover(false);
  }, true);
  return {
    layout(active) {
      enabled = active;
      if (enabled) {
        details.append(system);
        status.insertBefore(engine, progress);
      } else if (system.parentElement !== results) {
        system.querySelector('.engine-status-row').prepend(engine);
        systemBody.append(processing);
        results.prepend(system, overlays);
        dock.append(details);
        popover(false);
      }
    },
    select(page) {
      if (!enabled) return;
      if (page === 'image' && getState().image) {
        if (details.parentElement !== actions) {
          details.prepend(overlays);
          // Keep the live processing stage directly above the layer toggles.
          actions.prepend(processing);
          actions.append(details);
        }
        status.removeAttribute('aria-expanded');
        status.classList.remove('at-section');
        layers.classList.remove('at-section');
        details.hidden = false;
        actions.scrollTop = 0;
      } else {
        if (details.parentElement === actions) {
          results.prepend(overlays);
          systemBody.append(processing);
          dock.append(details);
        }
        popover(false);
      }
    },
    update(state) {
      const percent = state.busy ? Math.round(Math.max(0, Math.min(100, state.progress?.percent ?? 0))) + '%' : '';
      if (progress.textContent !== percent) {
        progress.textContent = percent;
        track.hidden = !percent;
        track.firstElementChild.style.width = percent;
      }
    },
  };
}

// Six large targets fit across even a narrow phone. Keep the remaining
// reference actions in a labeled list, preserving their normal event handlers.
function initMoreTools() {
  const tools = document.getElementById('tools');
  const menu = document.createElement('details');
  menu.id = 'phone-more';
  menu.innerHTML = '<summary>•••</summary><div></div>';
  const items = menu.querySelector('div');
  const original = [...tools.children];
  onLanguageChange(() => menu.querySelector('summary').setAttribute('aria-label', t('phone.more')));
  document.addEventListener('pointerdown', event => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  items.onclick = () => { menu.open = false; };
  menu.onkeydown = event => {
    if (event.key === 'Escape' && menu.open) {
      event.stopPropagation();
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  };
  return enabled => {
    if (enabled) {
      for (const id of ['help', 'methods', 'bug', 'about', 'cite']) items.append(document.getElementById('tool-' + id).parentElement);
      tools.append(menu);
    } else if (menu.isConnected) {
      menu.open = false;
      tools.replaceChildren(...original);
    }
  };
}

export function initMobile({ resetView, cancel, zoom, finish, removeDepth, dismissPointer }) {
  const root = document.documentElement;
  const compact = compactLayout();
  const nav = document.getElementById('phone-nav');
  const tabs = [...nav.querySelectorAll('button')];
  const control = (key) => document.getElementById('touch-' + key);
  const dock = initDock();
  initMobileSliders();
  const moreTools = initMoreTools();
  const editing = () => getState().mode === 'EDIT_POINTS';
  const edit = () => document.getElementById('btn-rect-edit-points').click();
  let previous = getState();
  const swipeHint = document.getElementById('swipe-hint');
  // Move the real panes so active controls, canvas pixels and scroll offsets
  // stay in sync. Only the two neighbours participate in each transition.
  const panes = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let swipe, moving, cleanup;
  function clearMotion() {
    clearTimeout(cleanup);
    for (const pane of moving?.pair ?? []) {
      pane.classList.remove('swiping', 'settling');
      pane.style.removeProperty('--slide-x');
    }
    moving = null;
  }
  function follow(dx) {
    if (reduced.matches) return;
    const i = tabs.findIndex(tab => tab.dataset.page === swipe.page);
    const step = -Math.sign(dx);
    if (!step || !panes[i+step]) return clearMotion();
    if (moving?.step !== step) {
      clearMotion();
      moving = { step, pair: [panes[i], panes[i+step]] };
      for (const pane of moving.pair) pane.classList.add('swiping');
    }
    const distance = Math.min(Math.abs(dx), panes[i].clientWidth);
    const shift = -step * distance;
    moving.pair[0].style.setProperty('--slide-x', shift+'px');
    moving.pair[1].style.setProperty('--slide-x', (shift + step*panes[i].clientWidth)+'px');
  }
  function settle(change) {
    if (!moving) return;
    const {step, pair} = moving;
    pair.forEach((pane, i) => {
      pane.classList.add('settling');
      pane.style.setProperty('--slide-x', ((i - Number(change))*step*100)+'%');
    });
    cleanup = setTimeout(clearMotion, 195);
  }
  const cancelSwipe = () => {
    clearMotion();
    swipe?.slider?.cancel();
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
        (root.dataset.page === 'image' && (state.mode || state.view.zoomBoxActive)) ||
        event.target.closest('input,select,textarea,.modal-overlay,dialog,#touch-pointer,#pointer-tools')
      )
        return;
      const canvas = event.target.id === 'main-canvas';
      if (canvas && root.classList.contains('arrow-active')) return;
      if (
        canvas && state.imageInfo &&
        (state.view.scale * state.imageInfo.width > event.target.clientWidth ||
          state.view.scale * state.imageInfo.height > event.target.clientHeight)
      )
        return;
      const { clientX: x, clientY: y } = event.touches[0];
      const input = event.target.closest('.slider-track')?.querySelector('input');
      const slider = input && sliderGesture(input, x, y, event.timeStamp);
      swipe = { x, y, canvas, slider, page: root.dataset.page };
    },
    { capture: true, passive: true },
  );
  document.addEventListener('touchcancel', cancelSwipe);
  document.addEventListener('touchmove', event => {
    if (!swipe) return;
    if (event.touches.length !== 1 || swipe.page !== root.dataset.page || nav.inert) return cancelSwipe();
    const touch = event.touches[0];
    const dx = Math.abs(touch.clientX - swipe.x), dy = Math.abs(touch.clientY - swipe.y);
    swipe.slider?.move(touch, event.timeStamp);
    if (!swipe.slider || swipe.slider.navigating) {
      if (!moving && dy > 8 && dx <= dy * 1.6) return cancelSwipe();
      if (moving || dx > 6 && dx > dy * 1.6) follow(touch.clientX - swipe.x);
    }
    // Keep vertical scrolling native. Cancel horizontal flings before the
    // browser can consume the next tap on the destination page.
    if (event.cancelable && dx > 6 && dx > dy * 1.6) event.preventDefault();
  }, {passive:false});
  document.addEventListener(
    'touchend',
    (event) => {
      if (!swipe || event.touches.length) return;
      const { page, x, y, canvas, slider } = swipe;
      if (page !== root.dataset.page || nav.inert) return cancelSwipe();
      swipe = null;
      const touch = event.changedTouches[0];
      const dx = touch.clientX - x, dy = touch.clientY - y;
      if (slider) {
        if (event.cancelable) event.preventDefault();
        if (slider.end(touch, event.timeStamp)) return;
      }
      const dest = swipeDestination(page, dx, dy);
      if (dest && moving && moving.step !== -Math.sign(dx)) clearMotion();
      settle(!!dest);
      if (!dest) return;
      if (event.cancelable) event.preventDefault();
      if (canvas) resetView();
      select(dest);
      if (dest === 'workflow' && getState().pxPerCm) {
        const section = document.querySelector('[data-section="pattern"] .section-header[aria-expanded=true]')?.closest('section')
          ?? document.querySelector('[data-section="analysis"]');
        section.querySelector('[aria-expanded=false]')?.click();
        section.scrollIntoView({ block: 'start' });
      }
    },
    { passive: false },
  );

  function select(page) {
    if (page !== 'image' || !compact.matches) dismissPointer();
    if (compact.matches && root.dataset.page !== page) {
      document.querySelectorAll('#toast-container :is(.info, .success)').forEach(el => el.remove());
    }
    dock.select(page);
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
  // Show the image before the tool runs. A guided click can immediately
  // advance to a different panel, which must stay in view.
  document.getElementById('tools').addEventListener('click', (event) => {
    if (compact.matches && event.target.closest('#tool-zoomIn,#tool-zoomOut,#tool-inspect,#tool-pointer')) select('image');
  }, {capture: true});
  control('fit').onclick = resetView;
  control('zoom').onclick = zoom;
  control('done').onclick = () => editing() ? edit() : cancel();
  control('calibrate').onclick = () => document.getElementById('btn-rect-calibrate').click();
  control('finish').onclick = finish;
  for (const action of ['add', 'delete']) {
    control('mark-' + action).onclick = () => {
      dismissPointer();
      if (!editing()) edit();
      removing = action === 'delete';
      sync(getState());
    };
  }
  control('delete').onclick = () => {
    if (getState().hoverDepthId != null && confirm(t('phone.confirmDelete'))) {
      removeDepth();
      dismissPointer();
    }
  };

  function sync(state) {
    const prev = previous;
    previous = state;
    if (state.mode !== prev.mode || state.image !== prev.image || state.busy !== prev.busy ||
        state.view.zoomBoxActive !== prev.view.zoomBoxActive) dismissPointer();
    if (!compact.matches || state.mode !== 'EDIT_POINTS') removing = false;
    const arrow = document.getElementById('tool-pointer');
    arrow.disabled = !state.image || !!state.busy;
    if ((!compact.matches || !state.image) && arrow.getAttribute('aria-pressed') === 'true') {
      arrow.setAttribute('aria-pressed', 'false');
      root.classList.remove('arrow-active');
    }
    if (!compact.matches) return;
    dock.update(state);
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
    const line = state.rectification.currentLine;
    const marks = !!line && (!active || editing()) && !state.busy;
    control('marks').hidden = !marks;
    if (marks) {
      const count = document.getElementById('mark-count');
      if (count.value !== String(line.points.length)) count.value = line.points.length;
      control('mark-add').setAttribute('aria-pressed', String(editing() && !removing));
      control('mark-delete').setAttribute('aria-pressed', String(editing() && removing));
    }
    control('calibrate').hidden = !marks || editing();
    control('calibrate').disabled = (line?.points.length ?? 0) < 2;
    control('zoom').hidden = !state.image || !!active || marks || !!state.busy || state.hoverDepthId != null;
    control('finish').hidden = state.mode !== 'DRAW_POLYLINE' || state.busy;
    control('finish').disabled = state.rectification.tempPolyline.length < 2;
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
    const hint = state.image && key ? instruction(key, state.batch) : '';
    if (guide.textContent !== hint) guide.textContent = hint;
    root.classList.toggle('has-picture', !!state.image);
  }

  function layout() {
    cancelSwipe();
    root.classList.toggle('compact', compact.matches);
    dock.layout(compact.matches && window.frameElement?.id !== 'demo-workspace');
    // Put navigation alongside the canvas tools, clear of the picture and scale.
    const actions = document.getElementById('canvas-actions');
    const files = document.getElementById('file-switcher');
    if (compact.matches) actions.prepend(files);
    else actions.before(files);
    moreTools(compact.matches);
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
