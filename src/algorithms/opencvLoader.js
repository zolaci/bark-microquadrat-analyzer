/**
 * algorithms/opencvLoader.js — Explicit OpenCV.js initialization helper
 *
 * Handles loading and initializing the locally bundled @techstark/opencv-js
 * WASM runtime without triggering JS Promise thenable recursion.
 *
 * IMPORTANT: Emscripten-compiled OpenCV.js attaches a `.then(cb)` method on the
 * `cv` Module object that remains present even after `calledRun === true`.
 * Passing `cv` directly to `Promise.resolve(cv)` or `resolve(cv)` causes an
 * infinite microtask loop under the Promises/A+ resolution procedure.
 * Therefore `waitForOpenCV` always resolves `{ cv }` (wrapped in a plain object).
 *
 * @module algorithms/opencvLoader
 */

/** @type {Promise<{ cv: any }>|null} */
let _initPromise = null;

/**
 * Initialize OpenCV.js explicitly and wait until the WASM runtime is ready.
 *
 * @param {any} rawCvModule - The imported `@techstark/opencv-js` export (or global `cv`).
 * @param {{ timeoutMs?: number }} [opts]
 * @returns {Promise<{ cv: any }>} Plain wrapper `{ cv }` once WASM runtime is ready.
 */
export function waitForOpenCV(rawCvModule, opts = {}) {
  const timeoutMs = opts.timeoutMs ?? 30000;

  if (_initPromise) {
    return _initPromise;
  }

  _initPromise = new Promise((resolve, reject) => {
    const cvObj = rawCvModule && rawCvModule.default ? rawCvModule.default : rawCvModule;
    if (!cvObj || typeof cvObj !== 'object') {
      _initPromise = null;
      reject(new Error('OpenCV.js module did not export a valid cv object.'));
      return;
    }

    if (typeof cvObj.Mat === 'function' && typeof cvObj.cvtColor === 'function') {
      resolve({ cv: cvObj });
      return;
    }

    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        _initPromise = null;
        reject(new Error(`OpenCV.js initialization timed out after ${timeoutMs} ms.`));
      }
    }, timeoutMs);

    const finish = (readyCv) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const target = readyCv || cvObj;
      if (typeof target.Mat !== 'function') {
        _initPromise = null;
        reject(new Error('OpenCV.js runtime initialized without cv.Mat.'));
        return;
      }
      resolve({ cv: target });
    };

    try {
      if (typeof cvObj.then === 'function') {
        cvObj.then((readyCv) => finish(readyCv));
      } else {
        const prev = cvObj.onRuntimeInitialized;
        cvObj.onRuntimeInitialized = () => {
          if (typeof prev === 'function') prev();
          finish(cvObj);
        };
      }
    } catch (err) {
      settled = true;
      clearTimeout(timer);
      _initPromise = null;
      reject(err);
    }
  });

  return _initPromise;
}

/**
 * Reset cached initialization promise (primarily for tests).
 */
export function resetOpenCVLoaderCache() {
  _initPromise = null;
}
