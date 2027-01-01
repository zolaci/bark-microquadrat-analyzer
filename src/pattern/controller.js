import { getState, setState, subscribe } from '../state/AppState.js';
import { onLanguageChange } from '../i18n/index.js';
import { setCanvasStatus, setStatusIndicator } from '../ui/guide.js';
import { notify } from '../ui/toast.js';
import { compactLayout } from '../ui/mobile.js';
import { checkDimensions } from '../algorithms/limits.js';
import { structures, lenticelTargets, defaultSettings, defaultLayers, newEdit, newPattern, validSettings, validParameters, MAX_OBJECTS } from './model.js';
import { searchPatterns } from './search.js';
import { areaAvailable, restricted } from './area.js';
import { editAction, startReview, resetHistory, hasHistory } from './editor.js';
import { label, reviewHTML, statisticsHTML } from './presentation.js';

const byId = id => document.getElementById(id);
const control = key => byId('pattern-' + key);
const layerControl = key => control(key === 'areaLayer' ? 'area-layer' : key);
const button = key => byId('btn-' + key);
const compact = () => document.documentElement.classList.contains('compact');
// Set image width also calibrates a previously rectified photo opened through
// the regular file picker. The lock only governs tracing new reference scales.
const canUse = state => !!(state.image && state.pxPerCm > 0 && !state.batch);

export function patternFormValues() {
  const values = {};
  for (const [key, defaultValue] of Object.entries(defaultSettings)) {
    const field = control(key);
    values[key] = typeof defaultValue === 'boolean' ? field.checked :
      typeof defaultValue === 'number' ? field.valueAsNumber : field.value;
  }
  return values;
}

export function settingsFromForm(state, batch = false) {
  const values = patternFormValues();
  if (batch) {
    // Every batch image starts without examples or edits. The counting margin
    // and availability of ridges are checked against each image separately.
    values.useExamples = false;
    if (validParameters(values)) return values;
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
  if (restricted(values.area) && !areaAvailable(state, values)) {
    notify.warn(label('noRidges'));
    return null;
  }
  return values;
}

function populateForm(settings) {
  // Retain retired Plate measurements on import, but offer a supported target for a new run.
  if (settings.target === 'plate') settings = { ...settings, target: defaultSettings.target };
  for (const key of Object.keys(defaultSettings)) {
    const field = control(key);
    if (typeof settings[key] === 'boolean') field.checked = settings[key];
    else field.value = settings[key];
  }
}

export function enterReview() {
  const state = getState();
  const { pattern } = state;
  if (!pattern || !canUse(state) || state.busy) return;
  if (state.mode !== 'PATTERN') {
    if (control('header').getAttribute('aria-expanded') === 'false') openPatternPanel();
    const selected = pattern.objects.find(o => o.status === 'pending') ?? pattern.objects.find(o => o.status === 'accepted');
    const { target } = pattern.settings;
    const kind = lenticelTargets.includes(target) ? 'lenticel' : ['mixed','plate'].includes(target) ? 'unknown' : target;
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
  const previous = state.pattern?.settings.target;
  const changedStructure = previous !== settings.target &&
    (structures.includes(previous) || structures.includes(settings.target));
  if (changedArea && state.pattern.objects.length && !confirm(label('switchArea'))) return;
  if (!changedArea && changedStructure && state.pattern?.objects.some(o => o.status !== 'pending') &&
      !confirm(label('switchStructure'))) return;
  const pattern = changedArea || changedStructure ? newPattern(settings) : { ...(state.pattern || newPattern(settings)), settings };
  const examples = pattern.objects.filter(o => o.status !== 'pending');
  if (examples.length >= MAX_OBJECTS) return notify.warn(label('limit'));
  if (state.patternEdit?.draft.length && !confirm(label('discard'))) return;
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
        areaLayer: restricted(settings.area) || settings.marginMm > 0 } });
    setStatusIndicator('ok');
    const found = updated.objects.filter(o => o.status !== 'rejected').length;
    setCanvasStatus(() => found ? label('found', { found }) : label('noneFound'));
  } catch (error) {
    if (current.signal.aborted) return;
    console.error('Pattern detection failed', error);
    stop();
    const message = error.name === 'TimeoutError' ? label('timeout') : label('failed');
    setStatusIndicator('error', message);
    notify.error(message);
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
  control('target').onchange = () => {
    if (control('target').value === 'stripe') control('tone').value = 'light';
    else if (structures.includes(control('target').value)) control('tone').value = 'both';
    sync(getState(), true);
  };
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
      if (restricted(settings.area) && !areaAvailable(getState(), settings)) {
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
        populateForm(state.patternDraft ?? pattern?.settings ?? defaultSettings);
        control('options').open = false;
      }
    }
    const changed = old.pattern !== pattern;
    if (!force && !changed && old.image === image && old.mode === mode && old.patternEdit === edit &&
        old.analysis?.ridgeMask === state.analysis.ridgeMask && old.analysis?.fissureMask === state.analysis.fissureMask && old.busy === busy && old.patternLayers === patternLayers && old.batch === state.batch &&
        old.pxPerCm === state.pxPerCm) return;
    const ready = canUse(state);
    for (const key of Object.keys(defaultSettings)) control(key).disabled = busy;
    for (const area of ['ridge', 'fissure']) {
      const available = areaAvailable(state, { area });
      const field = control('area');
      field.querySelector('[value=' + area + ']').disabled = !available;
      if (!available && field.value === area) field.value = 'whole';
    }
    const plan = state.samplePlan;
    const combined = !!plan?.area && !state.batch && !!state.analysis.fissureMask;
    if (combined && !pattern && !(image !== old.image && state.patternDraft) && old.analysis?.fissureMask !== state.analysis.fissureMask) {
      control('target').value = plan.target;
      const available = areaAvailable(state, plan);
      if (available) control('area').value = plan.area;
    }
    // A hue-specific search does not have a brightness polarity.
    if (control('target').value === 'warmLenticel') {
      control('tone').value = 'both';
      control('tone').disabled = true;
    }
    for (const key of ['minMm','maxMm'])
      control(key).disabled = busy || structures.includes(control('target').value);
    control('area').disabled = busy || !!(state.batch && state.batch.phase !== 'ready');
    control('useExamples').closest('label').hidden = !!state.batch;
    button('pattern-metadata').hidden = !!state.batch;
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
