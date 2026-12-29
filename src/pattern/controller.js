import { getState, setState, subscribe } from '../state/AppState.js';
import { onLanguageChange } from '../i18n/index.js';
import { setCanvasStatus, setStatusIndicator } from '../ui/guide.js';
import { notify } from '../ui/toast.js';
import { compactLayout } from '../ui/mobile.js';
import { checkDimensions } from '../algorithms/limits.js';
import { defaultSettings, defaultLayers, newEdit, newPattern, validSettings, validParameters, MAX_OBJECTS } from './model.js';
import { searchPatterns } from './search.js';
import { ridgeAvailable } from './area.js';
import { editAction, startReview, resetHistory, hasHistory } from './editor.js';
import { label, reviewHTML, statisticsHTML } from './presentation.js';

const byId = id => document.getElementById(id);
const control = key => byId('pattern-' + key);
const layerControl = key => control(key === 'areaLayer' ? 'area-layer' : key);
const button = key => byId('btn-' + key);
const compact = () => document.documentElement.classList.contains('compact');
const canUse = state => !!(state.image && state.pxPerCm && state.rectification.locked && !state.batch);

export function settingsFromForm(state) {
  const values = {};
  for (const [key, defaultValue] of Object.entries(defaultSettings)) {
    const field = control(key);
    values[key] = typeof defaultValue === 'boolean' ? field.checked :
      typeof defaultValue === 'number' ? field.valueAsNumber : field.value;
  }
  if (state.batch) {
    // Every batch image starts without examples or edits. The counting margin
    // and availability of ridges are checked against each image separately.
    values.useExamples = false;
    if (validParameters(values) && values.marginMm < state.batch.width * 5) return values;
    control('options').open = true;
    notify.warn(label('invalidSettings'));
    return null;
  }
  const { width, height } = state.imageInfo;
  if (!validSettings(values, width, height, state.pxPerCm)) {
    control('options').open = true;
    notify.warn(label('invalidSettings'));
    return null;
  }
  try {
    checkDimensions(width, height, true);
  } catch {
    notify.warn(label('tooLarge'));
    return null;
  }
  if (values.area === 'ridge' && !ridgeAvailable(state, values)) {
    notify.warn(label('noRidges'));
    return null;
  }
  return values;
}

function populateForm(settings) {
  for (const key of Object.keys(defaultSettings)) {
    const field = control(key);
    if (typeof settings[key] === 'boolean') field.checked = settings[key];
    else field.value = settings[key];
  }
}

function enterReview() {
  const state = getState();
  const { pattern } = state;
  if (!pattern || !canUse(state) || state.busy) return;
  if (state.mode !== 'PATTERN') {
    const selected = pattern.objects.find(o => o.status === 'pending') ?? pattern.objects.find(o => o.status === 'accepted');
    const kind = pattern.settings.target === 'mixed' ? 'unknown' : pattern.settings.target;
    startReview(pattern, newEdit('review', selected?.id, kind));
  }
  if (compact()) document.querySelector('#phone-nav [data-page=image]').click();
}

let job = null;
function stop() {
  if (!job) return;
  job.abort();
  job = null;
  setState({ busy: false });
  setStatusIndicator('ok', label('stopped'));
}

export function openPatternPanel() {
  const header = control('header');
  if (header.getAttribute('aria-expanded') === 'false') header.click();
  if (!compact()) header.scrollIntoView({ block: 'nearest' });
  setState({ analysisView: 'pattern' });
}

async function run() {
  const state = getState();
  if (job || !canUse(state) || state.busy) return;
  const settings = settingsFromForm(state);
  if (!settings) return;
  const changedArea = state.pattern && state.pattern.settings.area !== settings.area;
  if (changedArea && state.pattern.objects.length && !confirm(label('switchArea'))) return;
  const pattern = changedArea ? newPattern(settings) : { ...(state.pattern || newPattern(settings)), settings };
  const examples = pattern.objects.filter(o => o.status !== 'pending');
  if (examples.length >= MAX_OBJECTS) return notify.warn(label('limit'));
  if ((examples.length < pattern.objects.length || state.patternEdit?.draft.length) && !confirm(label('confirmRun'))) return;
  const progress = percent => ({ stage: 'pattern', percent, messageKey: 'pattern.working' });
  const current = new AbortController();
  job = { image: state.image, abort: () => current.abort() };
  setState({ busy: true, mode: null, progress: progress(0) });
  setStatusIndicator('working', label('working'));
  try {
    const updated = await searchPatterns(state, pattern, {
      signal: current.signal,
      onProgress: percent => setState({ progress: progress(percent) }),
    });
    if (current.signal.aborted) return;
    resetHistory();
    job = null;
    setState({ pattern: updated, busy: false, analysisView: 'pattern',
      patternLayers: { ...getState().patternLayers, show: true, added: true,
        areaLayer: settings.area === 'ridge' || settings.marginMm > 0 } });
    setStatusIndicator('ok');
    setCanvasStatus(() => updated.run.found ? label('found', updated.run) : label('noneFound'));
  } catch (error) {
    if (current.signal.aborted) return;
    console.error('Pattern detection failed', error);
    stop();
    setStatusIndicator('error', label('failed'));
    notify.error(label('failed'));
  }
}

export function initPatterns() {
  const panel = control('panel');
  const review = control('review');
  const actions = byId('canvas-actions');
  const stats = control('stats');
  const viewport = compactLayout();
  let prev = {};
  button('run-pattern').onclick = run;
  button('stop-pattern').onclick = stop;
  button('review-pattern').onclick = enterReview;
  control('area').onchange = () => sync(getState(), true);
  button('pattern-metadata').onclick = () => button('metadata').click();
  button('clear-pattern').onclick = () => {
    if (!confirm(label('confirmClear'))) return;
    resetHistory();
    setState({ pattern: null, patternEdit: null, mode: null });
    setCanvasStatus(() => label('cleared'));
  };
  for (const key of Object.keys(defaultLayers)) {
    layerControl(key).onchange = e => setState({ patternLayers: { ...getState().patternLayers, [key]: e.target.checked } });
  }
  // These two inputs also apply to hand-drawn observations. Remeasure the
  // current records in place, keeping the detector's original tilt on run.
  for (const key of ['axisDeg', 'marginMm']) {
    control(key).onchange = ({ target }) => {
      const { pattern, imageInfo, pxPerCm } = getState();
      if (!pattern) return;
      const settings = { ...pattern.settings, [key]: target.valueAsNumber };
      if (!validSettings(settings, imageInfo.width, imageInfo.height, pxPerCm)) {
        target.value = pattern.settings[key];
        return notify.warn(label('invalidSettings'));
      }
      if (settings.area === 'ridge' && !ridgeAvailable(getState(), settings)) {
        target.value = pattern.settings[key];
        return notify.warn(label('noRidges'));
      }
      setState({ pattern: { ...pattern, settings } });
    };
  }
  review.onclick = e => {
    const action = e.target.closest('button')?.dataset.action;
    if (action) editAction(action);
  };
  review.onchange = e => editAction(e.target.id.slice('pattern-'.length), e.target.value);

  function sync(state, force = false) {
    const { pattern, patternEdit: edit, patternLayers, busy, image, mode } = state;
    const editing = mode === 'PATTERN';
    const old = prev;
    prev = state;
    if (image !== old.image) {
      if (job && image !== job.image) {
        job.abort();
        job = null;
      }
      resetHistory();
      if (!state.batch) {
        populateForm(pattern?.settings ?? defaultSettings);
        control('options').open = false;
      }
    }
    const changed = old.pattern !== pattern;
    if (!force && !changed && old.image === image && old.mode === mode && old.patternEdit === edit &&
        old.analysis?.ridgeMask === state.analysis.ridgeMask && old.busy === busy && old.patternLayers === patternLayers && old.batch === state.batch &&
        old.pxPerCm === state.pxPerCm && old.rectification.locked === state.rectification.locked) return;
    const ready = canUse(state);
    for (const key of Object.keys(defaultSettings)) control(key).disabled = busy;
    const ridges = state.batch ? state.batch.mode === 'both' : ridgeAvailable(state);
    control('area').disabled = busy || !!(state.batch && state.batch.phase !== 'ready');
    control('useExamples').closest('label').hidden = !!state.batch;
    button('pattern-metadata').hidden = !!state.batch;
    control('area').querySelector('[value=ridge]').disabled = !ridges;
    if (!ridges) control('area').value = 'whole';
    for (const id of ['run-pattern', 'review-pattern', 'clear-pattern'])
      button(id).disabled = !ready || busy;
    button('pattern-metadata').disabled = !!state.batch || !image;
    button('stop-pattern').hidden = !job;
    button('run-pattern').hidden = !!job || !!state.batch;
    button('review-pattern').hidden = button('clear-pattern').hidden = !pattern;
    control('setup').hidden = editing && !compact();
    const instruction = control('instruction');
    instruction.textContent = pattern && control('area').value !== pattern.settings.area
      ? label('rerunArea')
      : pattern?.run && !pattern.objects.length ? label('noneFound') : '';
    instruction.hidden = !instruction.textContent;
    for (const key of Object.keys(defaultLayers)) layerControl(key).checked = patternLayers[key];
    stats.hidden = !pattern;
    if (force || changed) stats.innerHTML = pattern ? statisticsHTML(state) : '';
    review.hidden = !editing;
    if (editing && (force || changed || old.patternEdit !== edit || old.mode !== mode)) {
      if (compact()) {
        if (review.parentElement !== actions) actions.prepend(review);
        if (old.mode !== mode || old.patternEdit?.tool !== edit.tool) actions.scrollTop = 0;
      } else {
        if (review.parentElement !== panel) panel.append(review);
      }
      const focus = review.contains(document.activeElement) ? document.activeElement.id : '';
      review.innerHTML = reviewHTML(state, hasHistory());
      if (!compact() && old.mode !== mode) panel.closest('section').scrollIntoView({ block: 'nearest' });
      if (focus && !compact()) byId(focus)?.focus({ preventScroll: true });
    }
  }
  subscribe(sync);
  onLanguageChange(() => sync(getState(), true));
  viewport.addEventListener('change', () => requestAnimationFrame(() => sync(getState(), true)));
}
