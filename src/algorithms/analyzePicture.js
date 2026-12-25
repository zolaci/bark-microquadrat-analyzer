import { recalculate3dSideGeometry, computeEcologicalIndices } from './ecologicalIndices.js';
import { USE_V50_PIPELINE } from '../../js/config/spine_settings.js';

export function snapshotRun(state) {
  const { imageData, params, pxPerCm, fissureTone } = state;
  if (!Number.isFinite(pxPerCm) || pxPerCm <= 0) throw Error('A positive finite scale is required');
  return {
    ...params,
    pxPerCm,
    fissureTone,
    v53: true,
    snapshot: {
      width: imageData.width,
      height: imageData.height,
      filename: state.imageInfo.filename,
      metadata: { ...state.metadata },
      overlays: { ...state.overlays },
    },
  };
}

// The worker client also assigns an independent message ID to each request.
export function runGuard() {
  let serial = 0;
  return (state) => {
    const token = ++serial;
    return (current) =>
      token === serial &&
      state.image === current.image &&
      state.imageData === current.imageData &&
      state.pxPerCm === current.pxPerCm;
  };
}

// Shared by single pictures, batch processing and the headless comparison tool.
export async function analyzePicture(state, pipeline, onProgress) {
  const { imageData } = state;
  if (state.analysis.status && USE_V50_PIPELINE) {
    return pipeline(imageData, snapshotRun(state), onProgress);
  }
  const result = await pipeline(
    imageData,
    {
      ...state.params,
      pxPerCm: state.pxPerCm,
      fissureTone: state.fissureTone,
      includeIntermediateMasks: true,
    },
    onProgress,
  );
  const prevDepths = state.analysis.fissureDepths || {};
  const prevDepthRecords = state.analysis.fissureDepthRecords || [];
  const estimatedSideArea3dCm2 = recalculate3dSideGeometry({
    analyzeSides: Boolean(result.paramsUsed?.analyzeSides),
    sideMaskData: result.sideMask,
    fissureMetrics: result.fissureMetrics,
    fissureDepthRecords: prevDepthRecords,
    pxPerCm: state.pxPerCm,
  });
  const eco = computeEcologicalIndices({
    ridgeMaskData: result.ridgeMask,
    estimatedSideArea3dCm2,
    fissureMetrics: result.fissureMetrics,
    fissureDepths: prevDepths,
    imgWidth: result.width,
    imgHeight: result.height,
    pxPerCm: state.pxPerCm,
  });

  return {
    status: null,
    fissureMask: { data: result.fissureMask, width: result.width, height: result.height },
    ridgeMask: result.ridgeMask
      ? { data: result.ridgeMask, width: result.width, height: result.height }
      : null,
    sideMask: result.sideMask ? { data: result.sideMask, width: result.width, height: result.height } : null,
    fissureSkeleton: { data: result.fissureSkeleton, width: result.width, height: result.height },
    ridgeSkeleton: result.ridgeSkeleton
      ? { data: result.ridgeSkeleton, width: result.width, height: result.height }
      : null,
    ridgeSpinePtsList: result.ridgeSpinePtsList || [],
    intermediateMasks: result.intermediateMasks
      ? { ...result.intermediateMasks, width: result.width, height: result.height }
      : null,
    fissureSpinePts: result.fissureSpinePts,
    fissureMetrics: result.fissureMetrics,
    fissureDepths: prevDepths,
    fissureDepthRecords: prevDepthRecords,
    estimatedSideArea3dCm2,
    vIndex: result.vIndex,
    xIndex: result.xIndex ?? 0,
    vIndexFissure: result.vIndexFissure ?? 0,
    xIndexFissure: result.xIndexFissure ?? 0,
    vIndexRidge: result.vIndexRidge ?? 0,
    xIndexRidge: result.xIndexRidge ?? 0,
    vxRecords: result.vxRecords || [],
    analysisVersion: result.analysisVersion ?? null,
    spineSettings: result.spineSettings ?? null,
    reddishBrownDetected: result.reddishBrownDetected,
    rugosityIndex: eco.rugosityIndex,
    fissureOrientationVector: eco.fissureOrientationVector,
    depthToWidthRatio: eco.depthToWidthRatio,
    summary: result.summary,
    paramsUsed: result.paramsUsed,
    timingMs: result.timingMs,
  };
}
