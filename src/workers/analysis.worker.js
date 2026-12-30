import { inspectPatch } from '../ui/patch.js';
const patchCache = {};
import {runV53} from '../../js/v53/analysis.js';
/**
 * workers/analysis.worker.js — Dedicated Web Worker for OpenCV.js scientific processing
 *
 * Keeps OpenCV.js WASM initialization and computationally intensive image
 * analysis off the browser UI thread.
 *
 * Message protocol (Worker <-> Main Thread):
 *   Incoming:
 *     { type: 'init' }
 *     { type: 'run-fissure-analysis', id: number, payload: { rgbaBuffer, width, height, params } }
 *   Outgoing:
 *     { type: 'worker-ready' }
 *     { type: 'opencv-status', status: 'loading'|'ready'|'error', stage?: string, error?: string, stack?: string }
 *     { type: 'progress', id: number, stage: string, percent: number, messageKey: string }
 *     { type: 'result', id: number, result: object }
 *     { type: 'error', id: number, error: string, stack?: string }
 *
 * @module workers/analysis.worker
 */

import rawCvModule from '@techstark/opencv-js';
import { waitForOpenCV } from '../algorithms/opencvLoader.js';
import { runFissurePipeline } from '../algorithms/fissurePipeline.js';
import { detectGraduationsAlongPolyline, rectifyImage } from '../algorithms/rectification.js';

/** @type {any} */
let cvInstance = null;
/** @type {Promise<void>|null} */
let initPromise = null;

function _formatError(err, fallback) {
  if (!err) return { message: fallback, stack: undefined };
  if (typeof err === 'string') return { message: err, stack: undefined };
  return {
    message: err.message || String(err) || fallback,
    stack: err.stack,
  };
}

// Catch any uncaught synchronous/async errors inside the worker so they are never swallowed.
self.addEventListener('error', (event) => {
  const details = _formatError(event.error || event.message, 'Uncaught error in analysis worker.');
  console.error('[AnalysisWorker] Uncaught error:', event);
  self.postMessage({
    type: 'opencv-status',
    status: 'error',
    stage: 'worker-runtime',
    error: details.message,
    stack: details.stack,
  });
});

self.addEventListener('unhandledrejection', (event) => {
  const details = _formatError(event.reason, 'Unhandled promise rejection in analysis worker.');
  console.error('[AnalysisWorker] Unhandled rejection:', event.reason);
  self.postMessage({
    type: 'opencv-status',
    status: 'error',
    stage: 'worker-runtime',
    error: details.message,
    stack: details.stack,
  });
});

async function ensureInitialized() {
  if (cvInstance) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    self.postMessage({ type: 'opencv-status', status: 'loading', stage: 'wasm' });

    try {
      const { cv } = await waitForOpenCV(rawCvModule);
      if (!cv || typeof cv.Mat !== 'function' || typeof cv.cvtColor !== 'function') {
        throw new Error('OpenCV.js WASM runtime initialized without expected cv.Mat / cv.cvtColor API.');
      }
      cvInstance = cv;
      self.postMessage({ type: 'opencv-status', status: 'ready', stage: 'ready' });
    } catch (err) {
      const details = _formatError(err, 'Failed to initialize OpenCV.js WASM runtime.');
      console.error('[AnalysisWorker] OpenCV WASM init failed:', err);
      initPromise = null;
      self.postMessage({
        type: 'opencv-status',
        status: 'error',
        stage: 'wasm',
        error: details.message,
        stack: details.stack,
      });
      throw err;
    }
  })();

  return initPromise;
}

self.addEventListener('message', async (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'init') {
    try {
      await ensureInitialized();
    } catch {
      // Status message with full error details already posted
    }
    return;
  }

  if (msg.type !== 'inspect-patch') patchCache.current = null;
  if (msg.type === 'run-fissure-analysis') {
    const { id, payload } = msg;
    try {
      await ensureInitialized();

      const { rgbaBuffer, width, height, params } = payload;
      const rgbaData = new Uint8ClampedArray(rgbaBuffer);

      const result = (params.v53 ? runV53 : runFissurePipeline)(
        cvInstance,
        { data: rgbaData, width, height },
        params,
        (progress) => {
          self.postMessage({
            type: 'progress',
            id,
            stage: progress.stage,
            percent: progress.percent,
            messageKey: progress.messageKey,
          });
        },
      );

      // Transfer underlying ArrayBuffers back with zero-copy
      const buffers = new Set();
      for (const value of [...Object.values(result), ...Object.values(result.intermediateMasks ?? {})]) {
        const data = value?.data ?? value;
        if (ArrayBuffer.isView(data)) buffers.add(data.buffer);
      }
      const transferables = [...buffers];

      self.postMessage({ type: 'result', id, result }, transferables);
    } catch (err) {
      const details = _formatError(err, 'Analysis failed in Web Worker.');
      console.error('[AnalysisWorker] Pipeline error:', err);
      self.postMessage({
        type: 'error',
        id,
        error: details.message,
        stack: details.stack,
      });
    }
    return;
  }

  if (msg.type === 'inspect-patch') {
    const {id,payload}=msg;
    try {
      await ensureInitialized();
      const result = inspectPatch(cvInstance, payload, patchCache);
      self.postMessage({type:'result',id,result}, result ? [result.pixels.buffer] : []);
    } catch (error) {
      self.postMessage({type:'error',id,error:String(error)});
    }
    return;
  }

  if (msg.type === 'detect-graduations') {
    const { id, payload } = msg;
    try {
      await ensureInitialized();
      const { rgbaBuffer, width, height, polyline, sensitivity } = payload;
      const rgbaData = new Uint8ClampedArray(rgbaBuffer);
      const points = detectGraduationsAlongPolyline(cvInstance, rgbaData, width, height, polyline, sensitivity);
      self.postMessage({ type: 'result', id, result: { points } });
    } catch (err) {
      const details = _formatError(err, 'Graduation detection failed in Web Worker.');
      console.error('[AnalysisWorker] Graduation detection error:', err);
      self.postMessage({
        type: 'error',
        id,
        error: details.message,
        stack: details.stack,
      });
    }
    return;
  }

  if (msg.type === 'rectify-image') {
    const { id, payload } = msg;
    try {
      await ensureInitialized();
      const { rgbaBuffer, width, height, lineA, lineB, side } = payload;
      const rgbaData = new Uint8ClampedArray(rgbaBuffer);
      const result = rectifyImage(cvInstance, rgbaData, width, height, lineA, lineB, side);
      const transferables = result.rgbaData?.buffer ? [result.rgbaData.buffer] : [];
      self.postMessage(
        {
          type: 'result',
          id,
          result: {
            rgbaBuffer: result.rgbaData.buffer,
            width: result.width,
            height: result.height,
            pxPerCm: result.pxPerCm,
          },
        },
        transferables,
      );
    } catch (err) {
      const details = _formatError(err, 'Rectification failed in Web Worker.');
      console.error('[AnalysisWorker] Rectification error:', err);
      self.postMessage({
        type: 'error',
        id,
        error: details.message,
        stack: details.stack,
      });
    }
  }
});

// Signal worker startup immediately, then begin loading OpenCV.js
self.postMessage({ type: 'worker-ready' });
ensureInitialized().catch(() => {});
