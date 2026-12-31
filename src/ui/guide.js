import { t, onLanguageChange } from '../i18n/index.js';
import { getState } from '../state/AppState.js';

const modeGuide = {
  DRAW_POLYLINE: 'draw',
  EDIT_POINTS: 'graduations',
  CALIB_P1: 'calibrate',
  CALIB_P2: 'second',
  CROP_START: 'crop',
  CROP_DRAG: 'crop',
  ADD_DEPTH: 'depth',
  INSPECT: 'inspect',
};

export function nextStep(state) {
  if (state.opencvStatus !== 'ready') return null;
  if (state.batch) return 'guide.batch.' + state.batch.phase;
  if (state.busy && state.progress?.stage === 'pattern') return 'pattern.working';
  if (state.busy)
    return state.progress?.stage === 'rectify' || state.progress?.stage === 'graduations'
      ? state.progress.messageKey
      : 'guide.working';
  if (!state.image) return 'guide.load';
  if (state.view?.zoomBoxActive) return 'guide.zoom';
  if (state.mode === 'PATTERN') return 'pattern.hint.' + state.patternEdit.tool;
  if (modeGuide[state.mode]) return 'guide.' + modeGuide[state.mode];
  const { lines = [], currentLine, tempPolyline } = state.rectification ?? {};
  if (tempPolyline?.length) return 'guide.resume';
  if (!state.pxPerCm) {
    if (lines.length >= 2) return 'guide.rectify';
    if (currentLine) return lines.length ? 'guide.calibrate' : 'guide.check';
    return lines.length ? 'guide.bottom' : 'guide.top';
  }
  if (state.pattern && (state.analysisView === 'pattern' || !state.analysis?.fissureMask)) return 'pattern.reviewDone';
  if (state.analysis?.fissureMask)
    return state.analysis.status === 'zero_detected' ? 'guide.zero' : 'guide.done';
  if (state.analysis?.status && state.analysis.status !== 'not_run') return 'guide.review';
  return state.fissureTone ? 'guide.run' : 'guide.tone';
}

// The results panel and the latest event must describe controls available on touch screens.
const touchKeys = {
  'guide.top': 'phone.rectify',
  'guide.draw': 'phone.scale',
  'guide.graduations': 'phone.calibrate',
  'guide.inspect': 'phone.inspect',
  'guide.depth': 'phone.depth',
  'canvas.drawPolylinePrompt': 'phone.scale',
  'canvas.editPointsPrompt': 'phone.marks',
  'canvas.addDepthPrompt': 'phone.depth',
  'canvas.calibP1Prompt': 'phone.first',
  'canvas.calibP2Prompt': 'phone.second',
  'guide.crop': 'phone.box',
  'guide.zoom': 'phone.box',
  'canvas.cropPrompt': 'phone.box',
  'canvas.zoomBoxPrompt': 'phone.box',
};
export function instruction(key, vars) {
  const compact = document.documentElement.classList.contains('compact');
  return t((compact && touchKeys[key]) || key, vars);
}

let operation = 'idle';
export function setStatusIndicator(status, message) {
  operation = status;
  if (message) setCanvasStatus(message);
  updateGuide(getState());
}

let eventText = '';
export function setCanvasStatus(text) {
  eventText = text;
  document.getElementById('last-event').textContent = typeof text === 'function' ? text() : text;
}
onLanguageChange(() => {
  if (typeof eventText === 'function') setCanvasStatus(eventText);
});

export function updateGuide(state) {
  const failure = state.opencvStatus === 'error';
  const busy = state.busy || ['running', 'stopping', 'saving'].includes(state.batch?.phase);
  const status = failure
    ? 'error'
    : state.opencvStatus !== 'ready'
      ? 'loading'
      : busy
        ? 'working'
        : operation === 'error'
          ? 'error'
          : operation === 'working'
            ? 'loading'
            : 'ready';
  document.getElementById('opencv-status-text').textContent = t('engine.' + status);
  document.getElementById('opencv-status-dot').className =
    'dot dot-' + ({ ready: 'ok', error: 'error' }[status] ?? 'working');
  document.getElementById('btn-retry-opencv').classList.toggle('hidden', !failure);
  const detail = document.getElementById('opencv-error-detail');
  detail.classList.toggle('hidden', !failure);
  detail.textContent = failure ? t('engine.failure') : '';
  const key = nextStep(state);
  const line = document.getElementById('next-step');
  line.hidden = !key;
  line.querySelector('span').textContent = key ? instruction(key, state.batch) : '';
}
