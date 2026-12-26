/**
 * workers/workerClient.js — Main-thread Web Worker client & lifecycle manager
 *
 * Manages the analysis Web Worker, tracks worker startup & OpenCV.js readiness
 * explicitly, reports detailed diagnostics on failure, supports safe retry,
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

/** @type {'idle'|'spawning'|'worker-ready'|'import'|'wasm'|'ready'|'error'} */
let _initStage = 'idle';

/** @type {number} */
let _nextJobId = 1;

/** @type {Map<number, { resolve: Function, reject: Function, onProgress?: Function }>} */
const _pendingJobs = new Map();

/** @type {Set<(status: string, error: string|null, stage?: string) => void>} */
const _statusListeners = new Set();

/** @type {Promise<void>|null} */
let _readyPromise = null;
let _resolveReady = null;
let _rejectReady = null;
let _readySettled = false;

function _emitStatus(status, error = null, stage = _initStage) {
  _opencvStatus = status;
  _opencvError = error;
  _initStage = stage;
  for (const cb of _statusListeners) {
    try {
      cb(status, error, stage);
    } catch (err) {
      console.error('[WorkerClient] Status listener error:', err);
    }
  }
}

function _settleReady(ok, err = null) {
  if (_readySettled) return;
  _readySettled = true;
  if (ok) {
    _resolveReady?.();
  } else {
    _rejectReady?.(err instanceof Error ? err : new Error(String(err || 'OpenCV.js initialization failed.')));
  }
}

function _rejectAllPendingJobs(err) {
  for (const [id, job] of _pendingJobs.entries()) {
    _pendingJobs.delete(id);
    job.reject(err);
  }
}

function _buildWorkerErrorMessage(event) {
  if (event instanceof ErrorEvent && event.message) {
    const loc = event.filename ? ` (${event.filename}:${event.lineno}:${event.colno})` : '';
    return `${event.message}${loc}`;
  }
  return (
    'Failed to load or execute analysis Web Worker. ' +
    'If running on GitHub Pages, verify the site is built with Vite (dist/) and served with valid JS MIME types.'
  );
}

function _ensureWorker() {
  if (_worker) return _worker;

  _readySettled = false;
  _readyPromise = new Promise((resolve, reject) => {
    _resolveReady = resolve;
    _rejectReady = reject;
  });

  _emitStatus('loading', null, 'spawning');
  console.info('[WorkerClient] Spawning analysis worker...');

  try {
    _worker = new Worker(new URL('./analysis.worker.js', import.meta.url), {
      type: 'module',
    });
  } catch (err) {
    const message = err?.message || 'Failed to construct Web Worker.';
    console.error('[WorkerClient] Worker construction failed:', err);
    _emitStatus('error', message, 'error');
    _settleReady(false, err);
    return null;
  }

  _worker.addEventListener('message', (event) => {
    const msg = event.data;
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'worker-ready') {
      console.info('[WorkerClient] Worker script started.');
      if (_opencvStatus === 'loading') {
        _emitStatus('loading', null, 'worker-ready');
      }
      return;
    }

    if (msg.type === 'opencv-status') {
      const stage = msg.stage || (msg.status === 'ready' ? 'ready' : msg.status === 'error' ? 'error' : 'loading');
      if (msg.status === 'error') {
        const detail = msg.error || 'OpenCV.js initialization failed.';
        console.error(`[WorkerClient] OpenCV.js error at stage "${stage}": ${detail}`, msg.stack || '');
        _emitStatus('error', detail, 'error');
        const errObj = new Error(detail);
        if (msg.stack) errObj.stack = msg.stack;
        _settleReady(false, errObj);
      } else if (msg.status === 'ready') {
        console.info('[WorkerClient] OpenCV.js WASM runtime is ready.');
        _emitStatus('ready', null, 'ready');
        _settleReady(true);
      } else {
        _emitStatus(msg.status, msg.error ?? null, stage);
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
        const errObj = new Error(msg.error || 'Analysis failed in Web Worker.');
        if (msg.stack) errObj.stack = msg.stack;
        job.reject(errObj);
      }
    }
  });

  _worker.addEventListener('error', (event) => {
    const message = _buildWorkerErrorMessage(event);
    console.error('[AnalysisWorker] ErrorEvent:', {
      message: event?.message,
      filename: event?.filename,
      lineno: event?.lineno,
      colno: event?.colno,
      error: event?.error,
      rawEvent: event,
    });
    _emitStatus('error', message, 'error');
    const errObj = event?.error instanceof Error ? event.error : new Error(message);
    _settleReady(false, errObj);
    _rejectAllPendingJobs(errObj);
  });

  _worker.addEventListener('messageerror', (event) => {
    const message = 'Web Worker message deserialization failed (messageerror).';
    console.error('[AnalysisWorker] messageerror:', event);
    const errObj = new Error(message);
    _emitStatus('error', message, 'error');
    _settleReady(false, errObj);
    _rejectAllPendingJobs(errObj);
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
 * Terminate any failed/stale worker and retry OpenCV.js initialization cleanly.
 *
 * @returns {Promise<void>}
 */
export function retryAnalysisWorker() {
  if (_worker) {
    try {
      _worker.terminate();
    } catch (err) {
      console.warn('[WorkerClient] Error terminating worker during retry:', err);
    }
    _worker = null;
  }

  _rejectAllPendingJobs(new Error('Analysis worker was restarted.'));
  _readyPromise = null;
  _resolveReady = null;
  _rejectReady = null;
  _readySettled = false;

  _ensureWorker();
  return _readyPromise;
}

/**
 * Get current OpenCV.js initialization status.
 *
 * @returns {{ status: 'uninitialized'|'loading'|'ready'|'error', error: string|null, stage: string }}
 */
export function getOpenCVStatus() {
  return { status: _opencvStatus, error: _opencvError, stage: _initStage };
}

/**
 * Subscribe to OpenCV.js status changes.
 *
 * @param {(status: string, error: string|null, stage?: string) => void} listener
 * @returns {() => void} Unsubscribe function
 */
export function onOpenCVStatusChange(listener) {
  _statusListeners.add(listener);
  listener(_opencvStatus, _opencvError, _initStage);
  return () => _statusListeners.delete(listener);
}

/**
 * Run Phase 2 fissure detection and bottom tracing inside the Web Worker.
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
  if (!worker) {
    return Promise.reject(new Error(_opencvError || 'Analysis Web Worker is unavailable.'));
  }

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

function _postWorkerImageJob(type, imageData, extraPayload) {
  if (_opencvStatus !== 'ready') {
    if (_opencvStatus === 'error') {
      return Promise.reject(new Error(_opencvError || 'OpenCV.js failed to load.'));
    }
    return Promise.reject(new Error('OpenCV.js is still loading. Please wait until initialization completes.'));
  }

  const worker = _ensureWorker();
  if (!worker) {
    return Promise.reject(new Error(_opencvError || 'Analysis Web Worker is unavailable.'));
  }

  const id = _nextJobId++;
  const copy = new Uint8ClampedArray(imageData.data);

  return new Promise((resolve, reject) => {
    _pendingJobs.set(id, { resolve, reject });
    worker.postMessage(
      {
        type,
        id,
        payload: {
          rgbaBuffer: copy.buffer,
          width: imageData.width,
          height: imageData.height,
          ...extraPayload,
        },
      },
      [copy.buffer],
    );
  });
}

/**
 * Detect scale graduation marks along a polyline inside the Web Worker.
 *
 * @param {ImageData} imageData
 * @param {Array<[number, number]>} polyline
 * @param {number} sensitivity
 * @returns {Promise<{ points: Array<[number, number]> }>}
 */
export function detectGraduationsInWorker(imageData, polyline, sensitivity) {
  return _postWorkerImageJob('detect-graduations', imageData, { polyline, sensitivity });
}

/**
 * Execute perspective rectification inside the Web Worker using OpenCV.js `cv.remap`.
 *
 * @param {ImageData} imageData
 * @param {object} lineA
 * @param {object} lineB
 * @returns {Promise<{ rgbaBuffer: ArrayBuffer, width: number, height: number, pxPerCm: number }>}
 */
export function rectifyImageInWorker(imageData, lineA, lineB) {
  return _postWorkerImageJob('rectify-image', imageData, { lineA, lineB });
}

// Structured clone keeps the original mask available for rendering and saving.
export function inspectInWorker(payload) {
  const worker = _ensureWorker();
  const id = _nextJobId++;
  return new Promise((resolve,reject)=>{
    _pendingJobs.set(id,{resolve,reject});
    try { worker.postMessage({type:'inspect-patch',id,payload}); }
    catch (error) { _pendingJobs.delete(id); reject(error); }
  });
}
