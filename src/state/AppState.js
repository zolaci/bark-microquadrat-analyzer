import { restricted, samplingMask } from '../pattern/area.js';
import { inspectingFeatures } from '../pattern/view.js';
import { defaultLayers } from '../pattern/model.js';
import { APP_VERSION } from '../../js/config/citation.js';
/**
 * state/AppState.js — Central application state
 *
 * Single source of truth for runtime state:
 *  - State is a plain JS object.
 *  - Mutations are performed via setState().
 *  - UI modules subscribe via subscribe().
 *  - Scientific algorithm modules NEVER import AppState directly.
 *
 * @module state/AppState
 */

const _initialState = {
  batch: null,
  samplePlan: null,
  patternDraft: null,
  fileCount: 0,
  pattern: null,
  patternEdit: null,
  patternLayers: defaultLayers,
  analysisView: 'fissure',
  patternInspector: false,
  featurePreview: null,
  // ── Image ──────────────────────────────────────────────────
  /** @type {HTMLImageElement|null} Currently loaded HTMLImageElement */
  image: null,

  /** @type {import('../image/ImageLoader').ImageInfo|null} */
  imageInfo: null,

  /** @type {string|null} Object URL for the loaded image (must be revoked on unload) */
  imageObjectUrl: null,

  /** @type {ImageData|null} Raw ImageData of the working image */
  imageData: null,

  // ── Scale / calibration ────────────────────────────────────
  /** Pixels per centimetre. null means uncalibrated. Python: self.current_pxcm */
  pxPerCm: null,

  // ── View state ─────────────────────────────────────────────
  view: {
    scale: 1.0,
    panX: 0.0,
    panY: 0.0,
    zoomBoxActive: false,
  },

  // ── Interaction mode ───────────────────────────────────────
  mode: null,

  // ── Rectification & reference scale calibration ──────────────────────
  rectification: {
    sensitivity: 70,
    lines: [],
    currentLine: null,
    tempPolyline: [],
    calibRef1Idx: null,
    calibRef2Idx: null,
    locked: false,
    singleScale: null,
  },

  // ── Cropping & single-level undo ───────────────────────────
  crop: {
    undoImageData: null,
    undo: null,
    topMarginMm: 0.0,
    botMarginMm: 0.0,
  },

  // ── Overlay visibility ─────────────────────────────────────
  overlays: {
    fissures: true,
    ridge: true,
    side: true,
    fissureBottoms: true,
    ridgeTops: true,
    vxSegments: false,
  },

  // ── Analysis parameters (Python v37 defaults) ──────────────
  params: {
    refineLines: true,
    kernelCm: 0.05,
    minAreaCm2: 0.15,
    minLineLengthCm: 0.05,
    analyzeSides: false,
    refineChannels: false,
  },

  // ── Analysis results ───────────────────────────────────────
  analysis: {
    status: 'not_run',
    snapshot: null,
    sourceVersion: APP_VERSION,
    network: null,
    widthMap: null,
    nextDepthId: 1,
    excludedDepthRecords: [],
    /** @type {{ data: Uint8Array, width: number, height: number }|null} */
    fissureMask: null,
    /** @type {{ data: Uint8Array, width: number, height: number }|null} */
    ridgeMask: null,
    /** @type {{ data: Uint8Array, width: number, height: number }|null} */
    sideMask: null,
    /** @type {{ data: Uint8Array, width: number, height: number }|null} */
    fissureSkeleton: null,
    /** @type {{ data: Uint8Array, width: number, height: number }|null} */
    ridgeSkeleton: null,
    /** @type {Array<Array<[number, number]>>} */
    ridgeTopPtsList: [],
    /** @type {{ dark: Uint8Array|null, reddishBrown: Uint8Array|null, light: Uint8Array|null, fused: Uint8Array|null, width: number, height: number }|null} */
    intermediateMasks: null,
    /** @type {Record<number, Array<Array<[number, number]>>>} */
    fissureBottomPts: {},
    fissureMetrics: [],
    fissureDepths: {},
    fissureDepthRecords: [],
    estimatedSideArea3dCm2: null,
    xIndex: 0,
    vIndex: 0,
    vIndexFissure: 0,
    xIndexFissure: 0,
    vIndexRidge: 0,
    xIndexRidge: 0,
    vxRecords: [],
    analysisVersion: null,
    lineSettings: null,
    reddishBrownDetected: false,
    summary: null,
    paramsUsed: null,
    timingMs: null,
    rugosityIndex: null,
    fissureOrientationVector: null,
    depthToWidthRatio: null,
  },

  /** Transient selection for the canvas inspector */
  inspectedPatch: null,

  /** Currently hovered depth record ID on canvas (null = none) */
  hoverDepthId: null,

  /** Currently hovered V/X record index on canvas (null = none) */
  hoverVx: null,

  // ── Extra metadata (matches Python self.extra_metadata) ────
  metadata: {
    id: '',
    species: '',
    circumference_cm: '',
    dbh_cm: '',
    bark_thickness_mm: '',
    orientation: '',
    comment: '',
  },

  // ── UI & Runtime ───────────────────────────────────────────
  /** The selected fissure tone, empty before selection. */
  fissureTone: '',

  /** Active UI language */
  language: 'en',

  /** Whether analysis is running */
  busy: false,

  /** OpenCV.js worker status: 'uninitialized' | 'loading' | 'ready' | 'error' */
  opencvStatus: 'uninitialized',
  opencvError: null,

  /** Progress info while busy */
  progress: {
    stage: '',
    percent: 0,
    messageKey: '',
  },
};

/** @type {typeof _initialState} */
let _state = _cloneInitial(_initialState);

/** @type {Set<(state: typeof _initialState) => void>} */
const _subscribers = new Set();

/**
 * Read current application state snapshot.
 *
 * @returns {typeof _initialState}
 */
export function getState() {
  return _state;
}

/**
 * Merge a partial state update and notify all subscribers.
 *
 * @param {Partial<typeof _initialState>} patch
 */
export function setState(patch) {
  const area = _state.pattern?.settings.area;
  if ('image' in patch && patch.image !== _state.image && !('samplePlan' in patch)) patch = { ...patch, samplePlan: null };
  const oldMask = samplingMask(_state.analysis, area);
  const DEEP_MERGE_KEYS = ['view', 'overlays', 'metadata', 'params', 'progress', 'rectification', 'crop'];

  for (const [key, value] of Object.entries(patch)) {
    if (key === 'analysis') {
      // A new run or image replaces every derived field, including optional statistics.
      _state = {..._state,analysis:{...(value.status ? getInitialAnalysisState() : _state.analysis),...value}};
    } else if (DEEP_MERGE_KEYS.includes(key) && value !== null && typeof value === 'object') {
      _state = {
        ..._state,
        [key]: { ..._state[key], ...value },
      };
    } else {
      _state = { ..._state, [key]: value };
    }
  }

  // A restricted search and its reviewed objects belong to one classification.
  // Restoring a saved session or crop supplies a matching pattern explicitly.
  if (!('pattern' in patch) && restricted(_state.pattern?.settings.area) &&
      oldMask !== samplingMask(_state.analysis, area)) {
    _state.pattern = null;
    if (_state.mode === 'PATTERN') _state.mode = null;
  }
  if (_state.mode !== 'PATTERN') _state.patternInspector = false;
  if (!inspectingFeatures(_state) || (!patch.featurePreview &&
      (patch.pattern || patch.patternEdit || patch.patternLayers))) _state.featurePreview = null;

  // The selected patch is meaningful only while its tool and masks are current.
  if ((_state.mode !== 'INSPECT' && !inspectingFeatures(_state)) || !_state.analysis.fissureMask ||
      (inspectingFeatures(_state) && (patch.patternEdit || _state.featurePreview))) {
    _state.inspectedPatch = null;
    if (_state.mode === 'INSPECT') _state.mode = null;
  }
  if (_state.mode && _state.view.zoomBoxActive) _state.view = {..._state.view, zoomBoxActive:false};
  if (_state.mode !== 'PATTERN' && _state.patternEdit) _state = { ..._state, patternEdit: null };
  _notifySubscribers();
}

/**
 * Reset state to initial values (call when unloading an image).
 * Preserves runtime OpenCV status and active language.
 */
export function resetState({ keepBatch = false } = {}) {
  if (_state.imageObjectUrl) {
    URL.revokeObjectURL(_state.imageObjectUrl);
  }
  const { language, opencvStatus, opencvError, batch, params, fissureTone, overlays } = _state;
  _state = _cloneInitial(_initialState);
  // Release all per-photo data without briefly leaving the batch UI or
  // resetting its controls between two images.
  if (keepBatch) Object.assign(_state, { batch, params, fissureTone, overlays });
  _state.language = language;
  _state.opencvStatus = opencvStatus;
  _state.opencvError = opencvError;
  _notifySubscribers();
}

/**
 * Return a fresh copy of the initial analysis state object.
 *
 * @returns {typeof _initialState.analysis}
 */
export function getInitialAnalysisState() {
  return _cloneInitial(_initialState.analysis);
}

/**
 * Reset analysis results only (keep image, calibration, and parameters).
 */
export function resetAnalysisState() {
  setState({
    analysis: getInitialAnalysisState(),
    inspectedPatch: null,
    hoverDepthId: null,
    hoverVx: null,
    mode: null,
  });
}

/**
 * Subscribe to state changes.
 *
 * @param {(state: typeof _initialState) => void} callback
 * @returns {() => void} Unsubscribe function
 */
export function subscribe(callback) {
  _subscribers.add(callback);
  return () => _subscribers.delete(callback);
}

function _notifySubscribers() {
  for (const cb of _subscribers) {
    try {
      cb(_state);
    } catch (e) {
      console.error('[AppState]', e);
    }
  }
}

function _cloneInitial(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function getInitialMetadata() {
  return { ..._initialState.metadata };
}

// A file carries its own settings and measurements. Language and worker
// readiness always come from the live application, even after a long import.
export function newWorkspace() {
  const { language, opencvStatus, opencvError, batch, ...workspace } = _cloneInitial(_initialState);
  return workspace;
}
