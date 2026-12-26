/**
 * algorithms/ecologicalIndices.js — 3D Side Geometry & Ecological Indices
 *
 * Authoritative Python v37 reference:
 *   `recalculate_3d_side_geometry` (lines 1993–2038)
 *   `compute_ecological_indices` (lines 3299–3337)
 *   (`microquadrat_analyzer - ridge detection_v37.py`)
 *
 * @module algorithms/ecologicalIndices
 */

import { countNonZeroUint8, roundTo } from './cvUtils.js';

/**
 * Calculate 3D side area using hypotenuse geometry strictly on the measured
 * <= 2 cm line sub-segments (v36/v37). Unmeasured line lengths remain 2D.
 *
 * @param {{
 *   analyzeSides: boolean,
 *   sideMaskData: Uint8Array|null,
 *   fissureMetrics: Array<{ length_cm: number }>,
 *   fissureDepthRecords: Array<{ length_cm?: number, depth_cm?: number }>,
 *   pxPerCm: number,
 * }} params
 * @returns {number|null}
 */
export function recalculate3dSideGeometry({
  analyzeSides,
  sideMaskData,
  fissureMetrics,
  fissureDepthRecords,
  pxPerCm,
}) {
  if (!analyzeSides || !sideMaskData || countNonZeroUint8(sideMaskData) === 0) {
    return null;
  }

  const sideArea2dCm2 = countNonZeroUint8(sideMaskData) / (pxPerCm * pxPerCm);

  if (!fissureDepthRecords || fissureDepthRecords.length === 0 || !fissureMetrics || fissureMetrics.length === 0) {
    return sideArea2dCm2;
  }

  let totalBottomLengthCm = 0.0;
  for (const m of fissureMetrics) {
    totalBottomLengthCm += m.length_cm;
  }
  if (totalBottomLengthCm <= 0) {
    return sideArea2dCm2;
  }

  const avgSideWidth2d = sideArea2dCm2 / (totalBottomLengthCm * 2.0);

  let total3dArea = 0.0;
  let totalMeasuredLenCm = 0.0;

  for (const rec of fissureDepthRecords) {
    const recLen = rec.length_cm ?? 0.0;
    const depthCm = rec.depth_cm ?? 0.0;
    if (recLen <= 0) continue;

    const sideWidth3d = Math.sqrt(depthCm * depthCm + avgSideWidth2d * avgSideWidth2d);
    total3dArea += sideWidth3d * (recLen * 2.0);
    totalMeasuredLenCm += recLen;
  }

  const unmeasuredLenCm = Math.max(0.0, totalBottomLengthCm - totalMeasuredLenCm);
  total3dArea += avgSideWidth2d * (unmeasuredLenCm * 2.0);

  return total3dArea;
}

/**
 * Compute ecological indices from analysis results (lines 3299–3337):
 *  - Rugosity Index (RI)
 *  - Fissure Orientation Vector (circular standard deviation in degrees)
 *  - Depth-to-Width Ratio (D/W)
 *
 * @param {{
 *   ridgeMaskData: Uint8Array|null,
 *   estimatedSideArea3dCm2: number|null,
 *   fissureMetrics: Array<{ orientation_deg: number, mean_width_cm: number }>,
 *   fissureDepths: Record<number|string, number>,
 *   imgWidth: number,
 *   imgHeight: number,
 *   pxPerCm: number,
 * }} params
 * @returns {{
 *   rugosityIndex: number|null,
 *   fissureOrientationVector: number|null,
 *   depthToWidthRatio: number|null,
 * }}
 */
export function computeEcologicalIndices({
  ridgeMaskData,
  estimatedSideArea3dCm2,
  fissureMetrics,
  fissureDepths,
  imgWidth,
  imgHeight,
  pxPerCm,
}) {
  const pxcm = pxPerCm ? pxPerCm : 1.0;
  const imgAreaCm2 = (imgWidth > 0 && imgHeight > 0) ? (imgWidth * imgHeight) / (pxcm * pxcm) : 1.0;

  // 1. Rugosity Index
  let rugosityIndex = null;
  if (estimatedSideArea3dCm2 !== null && estimatedSideArea3dCm2 !== undefined && imgAreaCm2 > 0) {
    const ridgeArea = ridgeMaskData ? countNonZeroUint8(ridgeMaskData) / (pxcm * pxcm) : 0.0;
    const total3d = ridgeArea + (estimatedSideArea3dCm2 || 0.0);
    rugosityIndex = roundTo(total3d / imgAreaCm2, 4);
  }

  // 2. Fissure Orientation Vector (circular std of orientations)
  let fissureOrientationVector = null;
  if (fissureMetrics && fissureMetrics.length > 0) {
    let sinSum = 0.0;
    let cosSum = 0.0;
    for (const m of fissureMetrics) {
      const rad = (m.orientation_deg * Math.PI) / 180.0;
      sinSum += Math.sin(rad);
      cosSum += Math.cos(rad);
    }
    const sinMean = sinSum / fissureMetrics.length;
    const cosMean = cosSum / fissureMetrics.length;
    const R = Math.min(Math.hypot(sinMean, cosMean), 1.0 - 1e-10);
    fissureOrientationVector = roundTo((Math.sqrt(-2.0 * Math.log(R)) * 180.0) / Math.PI, 2);
  }

  // 3. Depth-to-Width Ratio
  let depthToWidthRatio = null;
  const depthVals = fissureDepths ? Object.values(fissureDepths) : [];
  if (depthVals.length > 0 && fissureMetrics && fissureMetrics.length > 0) {
    let depthSum = 0.0;
    for (const d of depthVals) depthSum += d;
    const meanDepthCm = depthSum / depthVals.length;

    let widthSum = 0.0;
    for (const m of fissureMetrics) widthSum += m.mean_width_cm;
    const meanWidthCm = widthSum / fissureMetrics.length;

    if (meanWidthCm > 0) {
      depthToWidthRatio = roundTo(meanDepthCm / meanWidthCm, 4);
    }
  }

  return {
    rugosityIndex,
    fissureOrientationVector,
    depthToWidthRatio,
  };
}
