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
 *     { type: 'opencv-status', status: 'loading'|'ready'|'error', error?: string }
 *     { type: 'progress', id: number, stage: string, percent: number, messageKey: string }
 *     { type: 'result', id: number, result: object }
 *     { type: 'error', id: number, error: string }
 *
 * @module workers/analysis.worker
 */

import rawCvModule from '@techstark/opencv-js';
import { waitForOpenCV } from '../algorithms/opencvLoader.js';
import { runFissurePipeline } from '../algorithms/fissurePipeline.js';

/** @type {any} */
let cvInstance = null;
/** @type {Promise<void>|null} */
let initPromise = null;

function ensureInitialized() {
  if (cvInstance) return Promise.resolve();
  if (initPromise) return initPromise;

  self.postMessage({ type: 'opencv-status', status: 'loading' });

  initPromise = waitForOpenCV(rawCvModule)
    .then(({ cv }) => {
      cvInstance = cv;
      self.postMessage({ type: 'opencv-status', status: 'ready' });
    })
    .catch((err) => {
      initPromise = null;
      self.postMessage({
        type: 'opencv-status',
        status: 'error',
        error: err?.message || 'Failed to initialize OpenCV.js',
      });
      throw err;
    });

  return initPromise;
}

self.addEventListener('message', async (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'init') {
    try {
      await ensureInitialized();
    } catch {
      // Status message already posted
    }
    return;
  }

  if (msg.type === 'run-fissure-analysis') {
    const { id, payload } = msg;
    try {
      await ensureInitialized();

      const { rgbaBuffer, width, height, params } = payload;
      const rgbaData = new Uint8ClampedArray(rgbaBuffer);

      const result = runFissurePipeline(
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
      const transferables = [];
      if (result.fissureMask?.buffer) transferables.push(result.fissureMask.buffer);
      if (result.fissureSkeleton?.buffer) transferables.push(result.fissureSkeleton.buffer);
      if (result.intermediateMasks) {
        for (const m of Object.values(result.intermediateMasks)) {
          if (m && m.buffer && !transferables.includes(m.buffer)) {
            transferables.push(m.buffer);
          }
        }
      }

      self.postMessage({ type: 'result', id, result }, transferables);
    } catch (err) {
      self.postMessage({
        type: 'error',
        id,
        error: err?.message || String(err),
      });
    }
  }
});

// Start loading OpenCV.js immediately when worker spawns
ensureInitialized().catch(() => {});
