/**
 * workers/workerClient.js — Main-thread Web Worker client & lifecycle manager
 *
 * Manages the analysis Web Worker, tracks OpenCV.js readiness explicitly,
 * and provides a Promise-based API for running the fissure analysis pipeline.
 *
 * @module workers/workerClient
 */

/** @type {Worker|null} */
let _worker = null;

/** @type {'uninitialized'|'loading'|'ready'|'error'} */
let _opencvStatus = 'uninitialized';

/** @type {string|null} */
let _opencvError = null;

/** @type {number} */
let _nextJobId = 1;

/** @type {Map<number, { resolve: Function, reject: Function, onProgress?: Function }>} */
const _pendingJobs = new Map();

/** @type {Set<(status: string, error: string|null) => void>} */
const _statusListeners = new Set();

/** @type {Promise<void>|null} */
let _readyPromise = null;
let _resolveReady = null;
let _rejectReady = null;

function _emitStatus(status, error = null) {
  _opencvStatus = status;
  _opencvError = error;
  for (const cb of _statusListeners) {
    try {
      cb(status, error);
    } catch (err) {
      console.error('[WorkerClient]', err);
    }
  }
}

function _ensureWorker() {
  if (_worker) return _worker;

  _readyPromise = new Promise((resolve, reject) => {
    _resolveReady = resolve;
    _rejectReady = reject;
  });

  _emitStatus('loading', null);

  _worker = new Worker(new URL('./analysis.worker.js', import.meta.url), {
    type: 'module',
  });

  _worker.addEventListener('message', (event) => {
    const msg = event.data;
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'opencv-status') {
      _emitStatus(msg.status, msg.error ?? null);
      if (msg.status === 'ready' && _resolveReady) {
        _resolveReady();
      } else if (msg.status === 'error' && _rejectReady) {
        _rejectReady(new Error(msg.error || 'OpenCV.js initialization failed.'));
      }
      return;
    }

    if (msg.type === 'progress') {
      const job = _pendingJobs.get(msg.id);
      if (job?.onProgress) {
        job.onProgress({
          stage: msg.stage,
          percent: msg.percent,
          messageKey: msg.messageKey,
        });
      }
      return;
    }

    if (msg.type === 'result') {
      const job = _pendingJobs.get(msg.id);
      if (job) {
        _pendingJobs.delete(msg.id);
        job.resolve(msg.result);
      }
      return;
    }

    if (msg.type === 'error') {
      const job = _pendingJobs.get(msg.id);
      if (job) {
        _pendingJobs.delete(msg.id);
        job.reject(new Error(msg.error || 'Analysis failed in Web Worker.'));
      }
    }
  });

  _worker.addEventListener('error', (err) => {
    const message = err?.message || 'Web Worker error occurred.';
    console.error('[AnalysisWorker]', err);
    _emitStatus('error', message);
    if (_rejectReady) _rejectReady(new Error(message));
    for (const [id, job] of _pendingJobs.entries()) {
      _pendingJobs.delete(id);
      job.reject(new Error(message));
    }
  });

  _worker.postMessage({ type: 'init' });
  return _worker;
}

/**
 * Explicitly start loading OpenCV.js inside the Web Worker.
 * Resolves when OpenCV.js is ready.
 *
 * @returns {Promise<void>}
 */
export function initAnalysisWorker() {
  _ensureWorker();
  return _readyPromise;
}

/**
 * Get current OpenCV.js initialization status.
 *
 * @returns {{ status: 'uninitialized'|'loading'|'ready'|'error', error: string|null }}
 */
export function getOpenCVStatus() {
  return { status: _opencvStatus, error: _opencvError };
}

/**
 * Subscribe to OpenCV.js status changes.
 *
 * @param {(status: string, error: string|null) => void} listener
 * @returns {() => void} Unsubscribe function
 */
export function onOpenCVStatusChange(listener) {
  _statusListeners.add(listener);
  listener(_opencvStatus, _opencvError);
  return () => _statusListeners.delete(listener);
}

/**
 * Run Phase 2 fissure detection & spine extraction inside the Web Worker.
 * Refuses to run if OpenCV.js has not finished loading.
 *
 * @param {ImageData} imageData
 * @param {object} params
 * @param {(progress: { stage: string, percent: number, messageKey: string }) => void} [onProgress]
 * @returns {Promise<object>}
 */
export function runFissureAnalysisInWorker(imageData, params, onProgress = null) {
  if (_opencvStatus !== 'ready') {
    if (_opencvStatus === 'error') {
      return Promise.reject(new Error(_opencvError || 'OpenCV.js failed to load.'));
    }
    return Promise.reject(new Error('OpenCV.js is still loading. Please wait until initialization completes.'));
  }

  const worker = _ensureWorker();
  const id = _nextJobId++;

  // Clone buffer so main-thread ImageData remains intact if caller reuses it
  const copy = new Uint8ClampedArray(imageData.data);

  return new Promise((resolve, reject) => {
    _pendingJobs.set(id, { resolve, reject, onProgress });
    worker.postMessage(
      {
        type: 'run-fissure-analysis',
        id,
        payload: {
          rgbaBuffer: copy.buffer,
          width: imageData.width,
          height: imageData.height,
          params,
        },
      },
      [copy.buffer],
    );
  });
}
