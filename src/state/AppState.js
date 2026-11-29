/**
 * state/AppState.js — Central application state
 *
 * This module holds the single source of truth for the application's runtime
 * state. It follows a simple reactive store pattern:
 *  - State is a plain JS object.
 *  - Mutations are performed via setState().
 *  - Components subscribe to changes via subscribe().
 *
 * Design rationale:
 *  - No framework dependencies.
 *  - Scientific algorithm modules receive state snapshots or specific slices;
 *    they should NOT import AppState directly (they receive data as arguments).
 *  - UI modules may import and subscribe to AppState.
 *
 * Property documentation mirrors the Python app's self.* attributes where
 * they correspond to the same concept.
 */

/**
 * @typedef {Object} ImageInfo
 * @property {string}  filename   - Original filename.
 * @property {number}  width      - Image width in pixels.
 * @property {number}  height     - Image height in pixels.
 * @property {string}  format     - Detected format string (e.g. 'PNG', 'JPEG').
 * @property {number}  filesize   - File size in bytes.
 */

/**
 * @typedef {Object} ExtraMetadata
 * @property {string} id
 * @property {string} species
 * @property {string} circumference_cm
 * @property {string} dbh_cm
 * @property {string} bark_thickness_mm
 * @property {'North'|'South'} orientation
 * @property {string} comment
 */

/**
 * @typedef {Object} ViewState
 * @property {number} scale   - Current zoom scale factor (1.0 = 100%).
 * @property {number} panX    - Horizontal pan offset in canvas pixels.
 * @property {number} panY    - Vertical pan offset in canvas pixels.
 */

/**
 * @typedef {Object} AnalysisState
 * @property {ImageData|null} fissureMask
 * @property {ImageData|null} ridgeMask
 * @property {ImageData|null} sideMask
 * @property {ImageData|null} fissureSkeleton
 * @property {object[]}       fissureMetrics
 * @property {Record<number,number>} fissureDepths  - fissure_id → depth_cm
 * @property {object[]}       fissureDepthRecords
 * @property {number|null}    estimatedSideArea3dCm2
 * @property {number}         xIndex
 * @property {number}         vIndex
 * @property {number|null}    rugosityIndex
 * @property {number|null}    fissureOrientationVector
 * @property {number|null}    depthToWidthRatio
 */

/**
 * Full application state shape.
 * @type {object}
 */
const _initialState = {
  // ── Image ──────────────────────────────────────────────────
  /** @type {HTMLImageElement|null} Currently loaded HTMLImageElement */
  image:        null,

  /** @type {ImageInfo|null} */
  imageInfo:    null,

  /** @type {string|null} Object URL for the loaded image (must be revoked on unload) */
  imageObjectUrl: null,

  /**
   * Raw ImageData of the working image (may differ from loaded if cropped/rectified).
   * @type {ImageData|null}
   */
  imageData:    null,

  // ── Scale / calibration ────────────────────────────────────
  /**
   * Pixels per centimetre. null means uncalibrated.
   * Python: self.current_pxcm
   * @type {number|null}
   */
  pxPerCm:      null,

  // ── View state ─────────────────────────────────────────────
  /** @type {ViewState} */
  view: {
    scale: 1.0,
    panX:  0.0,
    panY:  0.0,
  },

  // ── Interaction mode ───────────────────────────────────────
  /**
   * Active interaction mode on the canvas.
   * null | 'PAN' | 'ZOOM_BOX' | 'DRAW_POLYLINE' | 'EDIT_POINTS' |
   * 'CROP_DRAG' | 'CALIB_P1' | 'CALIB_P2' | 'ADD_DEPTH'
   * @type {string|null}
   */
  mode: null,

  // ── Overlay visibility ─────────────────────────────────────
  overlays: {
    fissures:    true,
    ridge:       true,
    side:        true,
    spines:      true,
    ridgeSpines: true,
  },

  // ── Analysis results ───────────────────────────────────────
  /** @type {AnalysisState} */
  analysis: {
    fissureMask:              null,
    ridgeMask:                null,
    sideMask:                 null,
    fissureSkeleton:          null,
    fissureMetrics:           [],
    fissureDepths:            {},
    fissureDepthRecords:      [],
    estimatedSideArea3dCm2:   null,
    xIndex:                   0,
    vIndex:                   0,
    rugosityIndex:            null,
    fissureOrientationVector: null,
    depthToWidthRatio:        null,
  },

  // ── Extra metadata (matches Python self.extra_metadata) ────
  /** @type {ExtraMetadata} */
  metadata: {
    id:               '',
    species:          '',
    circumference_cm: '',
    dbh_cm:           '',
    bark_thickness_mm:'',
    orientation:      'North',
    comment:          '',
  },

  // ── UI ────────────────────────────────────────────────────
  /** Selected fissure tone for analysis */
  fissureTone: '',  // 'Dark' | 'Reddish-brown' | 'Mixed (Dark & Reddish-brown)' | 'Light' | ''

  /** Active UI language */
  language: 'en',

  /** Whether the application is busy (e.g. running analysis) */
  busy: false,
};

// ─────────────────────────────────────────────────────────────────────────────
// Store implementation
// ─────────────────────────────────────────────────────────────────────────────

/** @type {typeof _initialState} */
let _state = _deepClone(_initialState);

/** @type {Set<(state: typeof _initialState) => void>} */
const _subscribers = new Set();

/**
 * Read a snapshot of the full state.
 * Returns a shallow clone — do not mutate the returned object.
 *
 * @returns {typeof _initialState}
 */
export function getState() {
  return _state;
}

/**
 * Merge a partial state update and notify all subscribers.
 * Supports one level of deep merge for nested objects (view, analysis, overlays, metadata).
 *
 * @param {Partial<typeof _initialState>} patch
 */
export function setState(patch) {
  const DEEP_MERGE_KEYS = ['view', 'analysis', 'overlays', 'metadata'];

  for (const [key, value] of Object.entries(patch)) {
    if (DEEP_MERGE_KEYS.includes(key) && value !== null && typeof value === 'object') {
      _state = {
        ..._state,
        [key]: { ..._state[key], ...value },
      };
    } else {
      _state = { ..._state, [key]: value };
    }
  }

  _notifySubscribers();
}

/**
 * Reset state to initial values (call when loading a new image).
 */
export function resetState() {
  // Revoke any existing object URL to prevent memory leaks
  if (_state.imageObjectUrl) {
    URL.revokeObjectURL(_state.imageObjectUrl);
  }
  _state = _deepClone(_initialState);
  _notifySubscribers();
}

/**
 * Reset analysis state only (keep image and calibration).
 */
export function resetAnalysisState() {
  setState({ analysis: _deepClone(_initialState.analysis) });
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

// ─────────────────────────────────────────────────────────────────────────────
// Internal helpers
// ─────────────────────────────────────────────────────────────────────────────

function _notifySubscribers() {
  for (const cb of _subscribers) {
    try { cb(_state); } catch (e) { console.error('[AppState]', e); }
  }
}

function _deepClone(obj) {
  // JSON round-trip is sufficient for plain-data state (no Dates, functions, etc.)
  return JSON.parse(JSON.stringify(obj));
}
