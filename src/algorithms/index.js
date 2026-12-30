/**
 * algorithms/index.js — Scientific algorithm module index
 *
 * Phase 2 implemented modules:
 *   - opencvLoader.js    — Explicit OpenCV.js WASM initialization wrapper
 *   - cvUtils.js         — Mat/RGBA conversions, 2D PCA, BFS, mask smoothing
 *   - segmentation.js    — Tone-specific segmentation (Dark, Reddish-brown, Light, Mixed) + fusion
 *   - lineExtraction.js — Tracing fissure bottoms and ridge tops (_extract_patch_spine port)
 *   - thinning.js        — Zhang-Suen morphological thinning (cv2.ximgproc.thinning replacement)
 *   - fissurePipeline.js — Integrated Phase 2 fissure pipeline & metrics
 *
 * Planned for future phases (Phases 3–5):
 *   - ridgeSideClassify.js — 6-score ensemble ridge vs. side classification
 *   - ecologicalIndices.js — Rugosity, orientation vector, D/W ratio, 3D side geometry
 *   - rectification.js     — Perspective rectification & graduation mark detection
 *   - calibration.js       — 2-point pixel/cm scale calibration
 *
 * @module algorithms/index
 */

export {
  initAnalysisWorker,
  retryAnalysisWorker,
  getOpenCVStatus,
  onOpenCVStatusChange,
  runFissureAnalysisInWorker,
  detectGraduationsInWorker,
  rectifyImageInWorker,
} from '../workers/workerClient.js';

export { FISSURE_TONES, segmentReddishBrown, segmentDarkKMeans, segmentLight, fuseToneMasks, runToneSegmentation } from './segmentation.js';
export { tracePatchLine } from './lineExtraction.js';
export { thinningZhangSuen } from './thinning.js';
export { computeVIndex, runFissurePipeline } from './fissurePipeline.js';
export { classifyRidgeAndSide, extractRidgeTopsAndXIndex } from './ridgeSideClassify.js';
export { projectPointOnPolyline, extractSubsegment } from './geometry.js';
export { recalculate3dSideGeometry, computeEcologicalIndices } from './ecologicalIndices.js';
export {
  samplePolylinePoints,
  convolveSame3,
  findGraduationPeaks,
  detectGraduationsAlongPolyline,
  sortPointsAlongPolyline,
  getNearestPointIndex,
  computeCalibratedCmCoords, singleScaleOptions,
  interp1D,
  computeRectificationGeometry,
  rectifyImage,
} from './rectification.js';
export { computePca2D, isLineInMask, bfsToTarget, smoothAndDeislandMask } from './cvUtils.js';

import { runFissureAnalysisInWorker } from '../workers/workerClient.js';

/**
 * Run the Phase 2 fissure analysis pipeline via the dedicated Web Worker.
 *
 * @param {ImageData} imageData
 * @param {{
 *   pxPerCm: number,
 *   fissureTone: string,
 *   kernelCm?: number,
 *   minAreaCm2?: number,
 *   minLineLengthCm?: number,
 *   includeIntermediateMasks?: boolean,
 * }} params
 * @param {(progress: { stage: string, percent: number, messageKey: string }) => void} [onProgress]
 * @returns {Promise<object>}
 */
export async function runAnalysisPipeline(imageData, params, onProgress = null) {
  return runFissureAnalysisInWorker(imageData, params, onProgress);
}
