import { setPanelExpanded } from './panels.js';
import { arrowLift } from './precision.js';
import { t, getLanguage, setLanguage } from '../i18n/index.js';
import { getState, setState, subscribe } from '../state/AppState.js';
import { aimDemoPoint, dismissPointer, imageToCanvas, render, resetView } from '../image/CanvasView.js';
import { patchNote } from '../image/annotations.js';
import { demoSample } from './repository.js';
import { graduationCorrections, overviewScale, referenceScales } from './demoScales.js';

const tours = {
  rectification: {
    icon: '<path d="M3 4l18 2-2 14-14-1zM8 5v4m4-4v3m4-2v4"/>',
    summary: 'demo.rectSummary', steps: 13, exports: 'demo.exportRect',
  },
  analysis: {
    icon: '<path d="M9 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3m7-18h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5M13 3l-3 6 4 4-3 8m-1-12L6 8m8 5 4-4"/>',
    summary: 'demo.analysisSummary', steps: 11, exports: 'demo.exportAnalysis',
  },
  pattern: {
    icon: '<ellipse cx="7" cy="6" rx="5" ry="2"/><path d="M17 3l4 6-4 6-4-6z"/><circle cx="7" cy="16" r="3"/><path d="M13 20h8"/>',
    summary: 'demo.patternSummary', steps: 7, exports: 'demo.exportPattern',
  },
  combined: {
    icon: '<path d="M12 2l-2 7 4 5-3 8M3 4v16m18-16v16M5 7h3m-3 9h5m5-9h4m-3 9h3"/>',
    summary: 'demo.combinedSummary', steps: 14, exports: 'demo.exportCombined',
  },
};

// The practice workspace gets its own AppState, canvas and worker. Closing it
// also cancels pending work without having to reconstruct the user's session.
export function openDemo() {
  const dialog = document.createElement('dialog');
  dialog.id = 'demo-dialog';
  dialog.setAttribute('aria-label', t('tool.demo'));
  const close = document.createElement('button');
  close.id = 'demo-exit';
  close.setAttribute('aria-label', t('demo.exit'));
  close.textContent = '×';
  close.onclick = () => dialog.close();
  dialog.append(close);
  const menu = document.createElement('div');
  menu.className = 'demo-menu';
  menu.innerHTML = `<h2>${t('demo.choose')}</h2><p>${t('demo.intro')}</p>`;
  for (const [kind, {icon, summary}] of Object.entries(tours)) {
    const button = document.createElement('button');
    button.dataset.demo = kind;
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>
      <strong>${t('demo.' + kind)}</strong>
      <span>${t(summary)}</span>`;
    button.onclick = () => {
      menu.remove();
      dialog.classList.add('playing');
      const coach = document.createElement('div');
      coach.className = 'demo-coach';
      coach.innerHTML = `<div aria-live="polite" aria-atomic="true"><strong>${t('demo.' + kind)}</strong>
        <p>${t('demo.loading')}</p></div><button id="demo-next" hidden></button>
        <progress value="0" max="1"></progress>`;
      const frame = document.createElement('iframe');
      frame.id = 'demo-workspace';
      frame.title = t('demo.' + kind);
      frame.dataset.kind = kind;
      frame.lang = getLanguage();
      frame.src = location.pathname;
      frame.onload = () => {
        if (!frame.contentDocument?.documentElement.classList.contains('demo-running')) {
          coach.querySelector('p').textContent = t('demo.error');
        }
      };
      dialog.append(coach, frame);
      close.focus();
    };
    menu.append(button);
  }
  dialog.append(menu);
  dialog.onclose = () => {
    dialog.remove();
    document.getElementById('tool-demo').focus();
  };
  document.body.append(dialog);
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else {
    const background = [...document.body.children].filter(el => el !== dialog && !el.inert);
    background.forEach(el => { el.inert = true; });
    dialog.setAttribute('open','');
    dialog.setAttribute('role','dialog');
    dialog.setAttribute('aria-modal','true');
    Object.assign(dialog.style, {position:'fixed', inset:'0', zIndex:10000});
    const escape = e => { if (e.key === 'Escape') dialog.close(); };
    document.addEventListener('keydown', escape);
    dialog.close = () => {
      document.removeEventListener('keydown', escape);
      background.forEach(el => { el.inert = false; });
      dialog.onclose();
    };
  }
  menu.querySelector('button').focus();
}

const byId = (id) => document.getElementById(id);
const clicked = (element) =>
  new Promise((resolve) => element.addEventListener('click', resolve, { once: true }));

function waitFor(check, timeout) {
  if (check(getState())) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer =
      timeout &&
      setTimeout(() => {
        stop();
        reject(Error('Demo step timed out'));
      }, timeout);
    const stop = subscribe((state) => {
      if (check(state)) {
        clearTimeout(timer);
        stop();
        resolve();
      }
    });
  });
}

function revealTarget(focus) {
  const showStart = focus.matches('#stats-panel, #pattern-stats, #pattern-review, .compact #default-parameters');
  focus.scrollIntoView({ block: showStart ? 'start' : 'center' });
}

// Keep the actual target interactive, including its label and focus ring.
// Blurring sibling subtrees avoids a screenshot or a duplicate button.
function spotlight(target, page = 'image') {
  document.querySelectorAll('.demo-fog').forEach((el) => {
    el.inert = false;
    el.classList.remove('demo-fog');
  });
  document.querySelector('.demo-target')?.classList.remove('demo-target');
  // Only expose 4/a while its own controls are in the spotlight.
  if (!target?.closest('[data-section="analysis"]')) setPanelExpanded('analysis', false);
  if (target?.closest('#left-panel')) page = 'workflow';
  if (target?.closest('#right-panel')) page = 'results';
  const header = target?.closest('section')?.querySelector('.section-header');
  if (header !== target && header?.getAttribute('aria-expanded') === 'false') header.click();
  document.querySelector('#phone-nav [data-page="' + page + '"]').click();
  document.documentElement.classList.toggle('demo-tools', !!target?.closest('#top-bar'));
  const focus = target?.closest('label') ?? target;
  for (const id of ['left-panel', 'right-panel', 'top-bar']) {
    const dim = (el) => {
      if (el === focus) return;
      if (focus && el.contains(focus)) {
        for (const child of el.children) dim(child);
      } else {
        el.classList.add('demo-fog');
        el.inert = true;
      }
    };
    dim(byId(id));
  }
  const reviewing = target === byId('pattern-review');
  document.documentElement.classList.toggle('demo-review', reviewing);
  byId('main-canvas').inert = !reviewing && target !== byId('main-canvas');
  if (focus) {
    focus.classList.add('demo-target');
    revealTarget(focus);
    target.focus({ preventScroll: true });
  }
}

function guide(frame) {
  const dialog = frame.closest('dialog');
  const coach = dialog.querySelector('.demo-coach');
  const next = coach.querySelector('button');
  const message = (text) => {
    coach.querySelector('p').textContent = text;
    coach.querySelector('div').scrollTop = 0;
  };
  const kind = frame.dataset.kind;
  const total = tours[kind].steps;
  let active;
  function show(step, key, id, vars) {
    dismissPointer();
    const root = document.documentElement;
    const mark = key === 'demo.path' || key === 'demo.endpoint';
    root.classList.toggle('demo-aim', mark || id === 'main-canvas');
    byId('demo-aim-hint').textContent = t(mark ? 'demo.tapMark' : 'demo.tapImage');
    const touchKeys = {
      'demo.path': 'demo.aimPath',
      'demo.endpoint': 'demo.aimEndpoint',
      'demo.patch': 'demo.aimPatch',
      'demo.parameters': 'demo.parametersTouch',
      'demo.exportRect': 'demo.exportRectTouch',
      'demo.exportAnalysis': 'demo.exportAnalysisTouch',
      'demo.exportPattern': 'demo.exportPatternTouch',
    };
    if (root.classList.contains('compact')) key = touchKeys[key] || key;
    next.hidden = true;
    const name = t('demo.' + kind);
    const progress = root.classList.contains('compact') ? 'demo.progressTouch' : 'demo.progress';
    coach.querySelector('strong').textContent = t(progress, { name, step, total });
    message(t(key, vars));
    coach.querySelector('progress').value = step / total;
    active = id;
    spotlight(byId(id));
  }
  // Mobile navigation changes automatically when activating an image tool.
  // Restore the guided panel after a switch between desktop and phone layouts.
  const layout = new MutationObserver(() => {
    const compact = document.documentElement.classList.contains('compact');
    if (compact !== wasCompact) {
      wasCompact = compact;
      spotlight(byId(active));
    }
  });
  let wasCompact = document.documentElement.classList.contains('compact');
  layout.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  // The coach and Next button can change the iframe height after spotlight()
  // scrolls. Keep the first parameter and the selected control visible.
  window.addEventListener('resize', () => {
    const focus = document.querySelector('.compact :is(#left-panel, #right-panel) .demo-target');
    if (focus) revealTarget(focus);
  });
  async function advance(label = 'demo.next') {
    next.textContent = t(label);
    next.hidden = false;
    next.focus({ preventScroll: true });
    await clicked(next);
    next.hidden = true;
  }
  async function action(step, key, id, vars) {
    show(step, key, id, vars);
    await clicked(byId(id));
  }
  async function optionalReview(step) {
    const review = byId('tool-inspect');
    show(step, 'demo.patternCheck', review.id);
    next.textContent = t('demo.skipReview');
    next.hidden = false;
    const choice = await Promise.race([clicked(next), clicked(review)]);
    next.hidden = true;
    if (choice.target === next) return;
    show(step, 'demo.patternEdit', 'pattern-review');
    // Review replaces its buttons after each edit. Follow the tool's state
    // instead of waiting for a click on a particular instance of Done.
    await waitFor(s => s.mode !== 'PATTERN');
    resetView();
  }
  async function complete() {
    byId('btn-merge-csv').hidden = true;
    show(total, tours[kind].exports, 'export-controls');
    const compact = document.documentElement.classList.contains('compact');
    coach.querySelector('p').append(' ', t(compact ? 'demo.samplesTouch' : 'demo.samples'));
    await advance('demo.finish');
    dialog.close();
  }
  async function introduction(key) {
    show(1, key);
    const root = document.documentElement;
    if (!root.classList.contains('compact')) return advance();

    // Let the user practice the real Image → Workflow gesture before tools take over.
    message(t('demo.swipe') + ' ' + t(key + 'Touch'));
    const cue = document.createElement('div');
    cue.className = 'swipe-example';
    cue.setAttribute('aria-hidden', 'true');
    cue.innerHTML = `<svg viewBox="0 0 160 60" fill="none" stroke="currentColor"
      stroke-linecap="round" stroke-linejoin="round" stroke-width="3">
      <path d="M32 30h106M124 16l14 14-14 14"/>
      <g><circle cx="35" cy="30" r="13" fill="#13333b"/>
      <circle cx="35" cy="30" r="6" fill="currentColor"/></g></svg>`;
    // Prevent a fast practice swipe from starting a native fling that eats the next tap.
    cue.addEventListener('touchstart', event => {
      if (event.cancelable && event.touches.length === 1) event.preventDefault();
    }, { passive: false });
    byId('canvas-wrapper').append(cue);
    root.classList.add('demo-swipe');
    const observer = new MutationObserver(() => {
      if (root.dataset.page === 'workflow' || !root.classList.contains('compact')) next.click();
    });
    observer.observe(root, { attributes: true, attributeFilter: ['class', 'data-page'] });
    await advance('demo.skipSwipe');
    observer.disconnect();
    root.classList.remove('demo-swipe');
    cue.remove();
  }
  return { show, advance, action, complete, message, introduction, optionalReview };
}

// The operator edits the detected points with the normal canvas tools.
// The checked set is optional and can itself be edited before continuing.
async function editGraduations(reference, fit) {
  const toolbar = document.createElement('div');
  toolbar.className = 'demo-graduations';
  toolbar.innerHTML = `<button id="demo-checked">${t('demo.checked')}</button>
    <button id="demo-edited"></button>`;
  // The same Add and Delete controls drive the practice photo and real images.
  const marks = byId('touch-marks');
  const done = toolbar.querySelector('#demo-edited');
  toolbar.prepend(marks);
  byId('center-panel').append(toolbar);
  fit();
  byId('demo-checked').onclick = () => {
    dismissPointer();
    const currentLine = getState().rectification.currentLine;
    setState({ rectification: { currentLine: { ...currentLine, points: reference } } });
    fit();
  };
  // Keep the hints separate from the photo, the normal editing tools and
  // the exported image. Panning only needs to reposition existing hints.
  const wrapper = byId('canvas-wrapper');
  let previous, hints = [];
  const sync = ({ rectification }) => {
    const points = rectification.currentLine.points;
    if (points !== previous) {
      previous = points;
      hints.forEach(({ icon }) => icon.remove());
      hints = graduationCorrections(points, reference).map(({ point, action }) => {
        const icon = document.createElement('span');
        icon.className = 'demo-correction ' + action;
        icon.textContent = action === 'add' ? '+' : '×';
        icon.setAttribute('aria-hidden', 'true');
        wrapper.append(icon);
        return { point, icon };
      });
    }
    for (const { point, icon } of hints) {
      const { x, y } = imageToCanvas(...point);
      icon.style.left = x + 'px';
      icon.style.top = y + 'px';
    }
    const ready = hints.length === 0;
    done.disabled = !ready;
    const touch = document.documentElement.classList.contains('compact');
    const key = touch ? (ready ? 'demo.finishTouch' : 'demo.checkTouch')
      : (ready ? 'demo.marksReady' : 'demo.markCount');
    done.textContent = t(key, { count: points.length });
  };
  sync(getState());
  const stop = subscribe(sync);
  await clicked(done);
  dismissPointer();
  stop();
  byId('touch-buttons').before(marks);
  toolbar.remove();
  return getState().rectification.currentLine.points;
}

async function trace(index, ui, tools) {
  const start = index ? 6 : 2;
  const referenceScale = t(index ? 'demo.bottom' : 'demo.top');
  const reference = referenceScales[index];
  let points = reference;
  const wrapper = byId('canvas-wrapper');
  await ui.action(start, index ? 'demo.drawBottom' : 'demo.drawTop', 'btn-rect-draw-line');
  const compact = () => document.documentElement.classList.contains('compact');
  if (compact() && !document.documentElement.classList.contains('arrow-active')) {
    await ui.action(start, 'demo.arrowOn', 'tool-pointer');
  }
  const pin = document.createElement('button');
  pin.id = 'demo-pin';
  pin.hidden = true;
  wrapper.append(pin);
  function fit() {
    const { mode, rectification } = getState();
    const { clientWidth: width, clientHeight: height } = wrapper;
    let [x, y] = points[50];
    let scale = overviewScale(points, width, height);
    if (mode === 'EDIT_POINTS') {
      // Start near the first extra or missing mark. Only refit on entry,
      // resize or loading the checked marks, so edits never move the view.
      const corrections = graduationCorrections(rectification.currentLine.points, reference);
      [x, y] = corrections[0]?.point ?? reference[50];
      scale = compact() ? 4 : 3;
    } else if (mode === 'CALIB_P1' || mode === 'CALIB_P2') {
      // Separate neighbouring millimetres enough to aim the arrow accurately.
      const mm = Number(pin.value);
      [x, y] = points[mm];
      scale = 3.2;
      const offset = Math.min(width / 4, (points[50][0] - points[40][0]) * scale / 2);
      x += (mm === 40 ? offset : -offset) / scale;
    }
    const lift = compact() && !pin.hidden ? arrowLift(wrapper.clientHeight) : 0;
    setState({
      view: { scale, panX: width / 2 - x * scale, panY: (height - lift) / 2 - y * scale },
    });
    render();
    positionPin();
  }
  function positionPin() {
    if (pin.hidden) return;
    const lift = compact() ? arrowLift(wrapper.clientHeight) : 0;
    const center = imageToCanvas(...points[Number(pin.value)]);
    pin.style.left = center.x + 'px';
    pin.style.top = center.y + lift + 'px';
    pin.style.setProperty('--lift', lift + 'px');
  }
  // Guided targets are image points. Follow a two-finger pan or pinch
  // without resetting the chosen magnification.
  const unpin = subscribe(positionPin);
  const resize = new ResizeObserver(fit);
  resize.observe(wrapper);
  async function mark(mm, key) {
    const vars = { referenceScale, mm, cm: mm / 10 };
    ui.show(key === 'demo.path' ? start : start + 3, key, compact() ? 'main-canvas' : null, vars);
    pin.value = mm;
    pin.setAttribute('aria-label', t(key, vars));
    pin.hidden = false;
    fit();
    // In a phone tour the glowing disc is a finger-position cue. The
    // normal canvas gesture, including moving the tip, places the point.
    let selected = points[mm];
    if (compact()) {
      pin.tabIndex = -1;
      selected = await aimDemoPoint(selected);
    } else {
      pin.focus({ preventScroll: true });
      await clicked(pin);
    }
    pin.hidden = true;
    return tools.place(...selected);
  }
  // Both segments cross the short millimetre divisions on this photo.
  for (const mm of [0, 50, 100]) await mark(mm, 'demo.path');
  ui.show(start + 1, 'demo.trace');
  await ui.advance('phone.finish');
  ui.show(start + 1, 'demo.detect');
  await tools.finish();
  const line = getState().rectification.currentLine;
  if (!line) throw Error('Graduation detection failed');
  ui.show(start + 1, 'demo.review', 'btn-rect-edit-points', { count: line.points.length });
  await clicked(byId('btn-rect-edit-points'));
  ui.show(start + 2, document.documentElement.classList.contains('compact') ? 'demo.editTouch' : 'demo.edit', 'main-canvas');
  points = await editGraduations(reference, fit);
  byId('btn-rect-edit-points').click();
  fit();
  do {
    await ui.action(start + 3, 'demo.calibrate', 'btn-rect-calibrate');
    await mark(40, 'demo.endpoint');
    const calibration = mark(50, 'demo.endpoint');
    await waitFor((s) => s.rectification.calibRef2Idx != null);
    const input = byId('modal-calib-input');
    // Ten 1 mm intervals span exactly 1 cm on this sample.
    input.readOnly = true;
    ui.show(start + 3, 'demo.distance', 'modal-calib-ok');
    await calibration;
  } while (getState().rectification.lines.length <= index);
  resize.disconnect();
  unpin();
  pin.remove();
  resetView();
}

async function rectification(ui, tools) {
  await ui.introduction('demo.raw');
  await trace(0, ui, tools);
  await trace(1, ui, tools);
  if (document.documentElement.classList.contains('arrow-active'))
    await ui.action(10, 'demo.arrowOff', 'tool-pointer');
  await ui.action(10, 'demo.rectify', 'btn-rect-execute');
  ui.show(10, 'status.rectifying');
  await waitFor((s) => !s.busy);
  if (!getState().pxPerCm) throw Error('Rectification failed');
  ui.show(10, 'demo.straight');
  await ui.advance();
  // Measured from the short millimetre graduations on the two bands.
  const margins = { top: 29, bottom: 13 };
  for (const [edge, value] of Object.entries(margins)) {
    const field = byId('input-crop-' + edge);
    field.value = value;
    field.dispatchEvent(new Event('input'));
  }
  await ui.action(11, 'demo.crop', 'btn-crop-margins', margins);
  ui.show(11, 'demo.working');
  await waitFor((s) => s.crop.undoImageData, 30000);
  ui.show(12, 'demo.cropped');
  await ui.advance();
  await ui.complete();
}

async function analysis(ui, combined = false) {
  await ui.introduction(combined ? 'demo.birch' : 'demo.ready');
  const tone = combined ? 'Reddish-brown' : 'Mixed (Dark & Reddish-brown)';
  for (const option of byId('select-fissure-tone').options) option.disabled = option.value !== tone;
  ui.show(2, combined ? 'demo.birchTone' : 'demo.tone', 'select-fissure-tone');
  await waitFor((s) => s.fissureTone === tone);
  for (const input of byId('default-parameters').querySelectorAll('input')) input.disabled = true;
  ui.show(3, 'demo.parameters', 'default-parameters');
  await ui.advance();
  ui.show(4, 'demo.sides', 'check-analyze-sides');
  await waitFor(s => s.params.analyzeSides);
  await ui.action(5, combined ? 'demo.birchRun' : 'demo.run', 'btn-run-analysis');
  ui.show(5, 'demo.working');
  const stopProgress = subscribe(({ busy, progress }) => {
    if (busy && progress.messageKey) ui.message(t(progress.messageKey) + ' · ' + progress.percent + '%');
  });
  await waitFor((s) => !s.busy);
  stopProgress();
  if (!getState().analysis.fissureMask) throw Error('Analysis failed');
  ui.show(6, 'demo.layers');
  await ui.advance();
  if (combined) return patternAnalysis(ui, true);
  ui.show(7, 'demo.vx', 'toggle-vx');
  await waitFor((s) => s.overlays.vxSegments);
  await ui.action(8, 'demo.inspect', 'tool-inspect');
  if (document.documentElement.classList.contains('compact'))
    await ui.action(9, 'demo.arrowOn', 'tool-pointer');
  ui.show(9, 'demo.patch', 'main-canvas');
  await waitFor((s) => s.inspectedPatch && !s.inspectedPatch.preview);
  // Keep the last reading visible even when the pointer leaves the image
  // or a mobile resize clears the transient canvas label.
  let reading;
  const report = ({ inspectedPatch: patch }) => {
    if (!patch || patch.preview || patch === reading) return;
    reading = patch;
    ui.message(t('demo.measured', { measurement: patchNote(patch).join(' · ') }));
  };
  report(getState());
  const stopReport = subscribe(report);
  await ui.advance();
  stopReport();
  if (document.documentElement.classList.contains('arrow-active'))
    await ui.action(10, 'demo.arrowOff', 'tool-pointer');
  ui.show(10, 'demo.stats', 'stats-panel');
  await ui.advance();
  await ui.complete();
}

async function choosePatternOption(ui, step, key, id, value) {
  const select = byId(id);
  const choice = select.querySelector('[value="' + value + '"]');
  if (choice.disabled) throw Error('Unavailable analysis option');
  for (const option of select.options) option.disabled = option !== choice;
  ui.show(step, key, id);
  while (select.value !== value) {
    await new Promise(resolve => select.addEventListener('change', resolve, { once: true }));
  }
}

async function patternAnalysis(ui, combined = false) {
  if (combined) {
    await ui.action(7, 'demo.birchOpen', 'pattern-header');
    await choosePatternOption(ui, 8, 'demo.birchArea', 'pattern-area', 'ridge');
    byId('pattern-options').open = true;
    await choosePatternOption(ui, 9, 'demo.birchTarget', 'pattern-target', 'acrossLenticel');
    byId('pattern-options').open = false;
  } else {
    await ui.introduction('demo.patternReady');
    await ui.action(2, 'demo.patternOpen', 'pattern-header');
  }
  const step = combined ? 10 : 3;
  await ui.action(step, combined ? 'demo.birchSearch' : 'demo.patternRun', 'btn-run-pattern');
  ui.show(step, 'demo.working');
  await waitFor(s => !s.busy);
  const run = getState().pattern?.run;
  if (!run) throw Error('Pattern search failed');
  ui.show(step + 1, 'demo.patternPhoto', undefined, { count: run.found });
  await ui.advance();
  await ui.optionalReview(step + 2);
  ui.show(step + 3, combined ? 'demo.birchStats' : 'demo.patternStats', 'pattern-stats');
  await ui.advance();
  await ui.complete();
}

export async function runDemo(tools) {
  const frame = window.frameElement;
  const dialog = frame.closest('dialog');
  setLanguage(frame.lang);
  document.documentElement.classList.add('demo-running');
  const hint = document.createElement('p');
  hint.id = 'demo-aim-hint';
  byId('center-panel').append(hint, byId('pointer-tools'));
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        dialog.close();
      }
    },
    true,
  );
  const ui = guide(frame);
  try {
    const sample = await demoSample(frame.dataset.kind);
    await tools.load(sample.file, sample.widthCm);
    // The pattern tour uses a separate detector and works independently of OpenCV.
    if (frame.dataset.kind !== 'pattern') {
      await waitFor((s) => ['ready', 'error'].includes(s.opencvStatus));
      if (getState().opencvStatus !== 'ready') throw Error('Demo unavailable');
    }
    const state = getState();
    if (!state.image) throw Error('Sample unavailable');
    if (
      frame.dataset.kind === 'rectification' &&
      (state.imageInfo.width !== 3060 || state.imageInfo.height !== 4080)
    )
      throw Error('Reference photo has changed');
    frame.classList.add('ready');
    if (frame.dataset.kind === 'pattern') await patternAnalysis(ui);
    else if (frame.dataset.kind === 'combined') await analysis(ui, true);
    else if (frame.dataset.kind === 'analysis') await analysis(ui);
    else await rectification(ui, tools);
  } catch (error) {
    console.error(error);
    ui.show(1, 'demo.error');
    await ui.advance('demo.exit');
    dialog.close();
  }
}
