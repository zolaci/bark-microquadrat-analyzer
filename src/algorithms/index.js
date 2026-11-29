/**
 * algorithms/index.js — Scientific algorithm module index
 *
 * This file documents the planned algorithm modules and exports
 * stub interfaces that will be replaced with real implementations
 * in future phases.
 *
 * =================================================================
 * IMPLEMENTATION STATUS
 * =================================================================
 *
 * Phase 1 (current):  NOT IMPLEMENTED — stubs only.
 * Phase 2 (planned):  Fissure detection, spine extraction.
 * Phase 3 (planned):  Ridge/side classification.
 * Phase 4 (planned):  Measurements, ecological indices.
 *
 * =================================================================
 * PLANNED MODULE STRUCTURE
 * =================================================================
 *
 * algorithms/
 *   fissureDetection.js   — Dark/light/mixed fissure segmentation
 *                           Python: run_fissure_detection(), detect_fissures_*()
 *   ridgeSideClassify.js  — Ridge vs. side region classification
 *                           Python: classify_ridge_and_side()
 *   skeletonisation.js    — Spine extraction (medial axis / thinning)
 *                           Python: fissure_skeleton, ridge_skeleton
 *   measurements.js       — Area, length, width, orientation metrics
 *                           Python: fissure_metrics[], x_index, v_index
 *   ecologicalIndices.js  — Rugosity, orientation vector, D/W ratio
 *                           Python: rugosity_index, fissure_orientation_vector
 *   rectification.js      — Perspective rectification (ruler-based)
 *                           Python: rectify()
 *   calibration.js        — Pixel/cm scale calibration
 *                           Python: execute_calibration()
 *   tickDetection.js      — Automatic ruler tick-mark detection
 *                           Python: detect_ticks_along_polyline()
 *
 * =================================================================
 * OPENCV.JS INTEGRATION PLAN
 * =================================================================
 *
 * When OpenCV.js is integrated (planned for Phase 2):
 *
 *  1. Download opencv.js from the official OpenCV releases page and
 *     place it in public/vendor/opencv.js (do NOT use a CDN).
 *
 *  2. Load it lazily in a Web Worker via importScripts() to avoid
 *     blocking the main thread during the heavyweight initialisation.
 *
 *  3. Each algorithm module will receive ImageData objects as input
 *     and return plain-object results (no OpenCV objects cross the
 *     module boundary — this ensures testability and replaceability).
 *
 *  4. The Web Worker will expose a postMessage-based API; the main
 *     thread sends task descriptors and receives result objects.
 *
 *  5. If a Python/OpenCV function cannot be reproduced exactly,
 *     the limitation will be documented in the relevant module's
 *     JSDoc comment and a nearest-equivalent implementation proposed.
 *
 * =================================================================
 *
 * @module algorithms/index
 */

// ─────────────────────────────────────────────────────────────────────────────
// Stub exports (not yet implemented)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Run the full analysis pipeline on the current image.
 * NOT YET IMPLEMENTED.
 *
 * @param {ImageData}  imageData
 * @param {object}     params
 * @param {number}     params.pxPerCm
 * @param {string}     params.fissureTone  - 'Dark'|'Reddish-brown'|'Mixed...'|'Light'
 * @param {number}     params.kernelCm
 * @param {number}     params.minAreaCm2
 * @param {number}     params.minSpineLengthCm
 * @param {boolean}    params.analyzeSides
 * @returns {Promise<never>}
 */
export async function runAnalysisPipeline(imageData, params) {  // eslint-disable-line
  throw new Error(
    'Scientific analysis pipeline is not yet implemented. ' +
    'This will be added in Phase 2 using OpenCV.js.'
  );
}
