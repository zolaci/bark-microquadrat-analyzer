import { encodeImagePng } from '../image/imageUtils.js';
import { downloadBlob } from './download.js';
import { checkDimensions, checkScale, MiB, MAX_ZIP_BYTES } from '../algorithms/limits.js';
import { APP_VERSION } from '../../js/config/citation.js';
/**
 * io/session.js — .bark session import/export (Python v53 with legacy import)
 *
 * The .bark format is a DEFLATE-compressed ZIP archive containing:
 *   image.png           — the working image (always present)
 *   fissure_mask.png    — fissure mask (optional, 0/255 grayscale)
 *   ridge_mask.png      — ridge mask (optional, 0/255 grayscale)
 *   side_mask.png       — side mask (optional, 0/255 grayscale)
 *   skeleton.png        — fissure skeleton (optional, 0/255 grayscale)
 *   session.json        — calibration, settings, geometry, measurements and metadata
 *
 * @module io/session
 */

import { t } from '../i18n/index.js';
import { snapshotRun } from '../algorithms/analyzePicture.js';
import { areaAvailable, restricted, samplingMask } from '../pattern/area.js';
import { PATTERN_HEADERS, patternValues } from '../pattern/csv.js';
import { restorePatterns, defaultLayers } from '../pattern/model.js';
import { initAnalysisWorker, runFissureAnalysisInWorker } from '../workers/workerClient.js';
import {resultRow} from '../../js/v53/result.js';
import {getInitialAnalysisState} from '../state/AppState.js';
import JSZip from 'jszip';
import { countNonZeroUint8 } from '../algorithms/cvUtils.js';
import { pyRound, resolveLineSettings } from '../../js/pipeline/analysis_v50.js';

/**
 * Convert AppState lowercase metadata keys to Python's `extra_metadata` keys.
 *
 * @param {object} meta
 * @returns {Record<string, string>}
 */
export function toPythonMetadata(meta = {}) {
  return {
    ID: meta.id ?? '',
    Species: meta.species ?? '',
    Circumference_cm: meta.circumference_cm ?? '',
    DBH_cm: meta.dbh_cm ?? '',
    Bark_thickness_mm: meta.bark_thickness_mm ?? '',
    Orientation: meta.orientation ?? '',
    Comment: meta.comment ?? '',
  };
}

/**
 * Convert Python's `extra_metadata` keys to AppState lowercase metadata keys.
 *
 * @param {object} pyMeta
 * @returns {Record<string, string>}
 */
export function fromPythonMetadata(pyMeta = {}) {
  const m = pyMeta || {};
  return {
    id: String(m.ID ?? m.id ?? ''),
    species: String(m.Species ?? m.species ?? ''),
    circumference_cm: String(m.Circumference_cm ?? m.circumference_cm ?? ''),
    dbh_cm: String(m.DBH_cm ?? m.dbh_cm ?? ''),
    bark_thickness_mm: String(m.Bark_thickness_mm ?? m.bark_thickness_mm ?? ''),
    orientation: String(m.Orientation ?? m.orientation ?? ''),
    comment: String(m.Comment ?? m.comment ?? ''),
  };
}

/**
 * Build the session.json payload, retaining the Python wire keys for 4/a.
 *
 * @param {object} state - Application state snapshot
 * @param {number} imgWidth
 * @param {number} imgHeight
 * @returns {object}
 */
export function buildSessionJson(state, imgWidth, imgHeight) {
  const analysis = state.analysis || {};
  const params = analysis.paramsUsed ?? state.params ?? {};
  const run = analysis.snapshot;
  const modern = !!analysis.status;
  const overlays = state.overlays || {};
  const fissureMetrics = analysis.fissureMetrics || [];

  const pxcm = state.pxPerCm ? state.pxPerCm : 1.0;
  const imgAreaCm2 = (imgWidth > 0 && imgHeight > 0) ? (imgHeight * imgWidth) / (pxcm * pxcm) : 0.0;
  const imgAreaM2 = imgAreaCm2 / 10000.0;

  const fissureCount = fissureMetrics.length;
  let totalFissureLengthCm = 0.0;
  for (const m of fissureMetrics) {
    totalFissureLengthCm += m.length_cm || 0.0;
  }
  const meanFissureLengthCm = fissureCount > 0 ? totalFissureLengthCm / fissureCount : 0.0;

  const vIndex = Math.trunc(analysis.vIndex ?? 0);
  const xIndex = Math.trunc(analysis.xIndex ?? 0);
  const vIndexFissure = Math.trunc(analysis.vIndexFissure ?? 0);
  const xIndexFissure = Math.trunc(analysis.xIndexFissure ?? 0);
  const vIndexRidge = Math.trunc(analysis.vIndexRidge ?? 0);
  const xIndexRidge = Math.trunc(analysis.xIndexRidge ?? 0);

  const fissureDepthsOut = {};
  for (const [k, v] of Object.entries(analysis.fissureDepths || {})) {
    fissureDepthsOut[String(k)] = v;
  }

  const fissureBottomPtsOut = {};
  for (const [k, v] of Object.entries(analysis.fissureBottomPts || {})) {
    fissureBottomPtsOut[String(k)] = v;
  }

  const ridgeTopPtsOut = (analysis.ridgeTopPtsList || []).map((seg) =>
    seg.map((pt) => [Number(pt[0]), Number(pt[1])]),
  );

  const vxRecordsOut = (analysis.vxRecords || []).map((r) => ({
    id: Math.trunc(r.id ?? 0),
    cls: String(r.cls ?? ''),
    kind: String(r.kind ?? ''),
    label: String(r.label ?? ''),
    points: (r.points || []).map((pt) => [Number(pt[0]), Number(pt[1])]),
    arms: (r.arms || []).map((arm) => arm.map((pt) => [Number(pt[0]), Number(pt[1])])),
  }));

  // Retain the Python wire keys for fissure bottoms and ridge tops in .bark archives.
  const saved = {
    version: '32.0',
    rectification: state.rectification && {
      lines: state.rectification.lines, currentLine: state.rectification.currentLine,
      singleScale: state.rectification.singleScale,
      locked: state.rectification.locked, sensitivity: state.rectification.sensitivity,
      tempPolyline: state.rectification.tempPolyline,
    },
    current_pxcm: params.pxPerCm ?? state.pxPerCm ?? null,
    original_path: run?.filename ?? state.imageInfo?.filename ?? '',
    fissure_tone: params.fissureTone ?? state.fissureTone ?? '',
    fissure_metrics: fissureMetrics,
    fissure_depths: fissureDepthsOut,
    fissure_depth_records: analysis.fissureDepthRecords || [],
    x_index: xIndex,
    v_index: vIndex,
    v_index_fissure: vIndexFissure,
    x_index_fissure: xIndexFissure,
    v_index_ridge: vIndexRidge,
    x_index_ridge: xIndexRidge,
    fissure_count_per_m2: pyRound(imgAreaM2 > 0 ? fissureCount / imgAreaM2 : 0.0, 4),
    v_index_per_m2: pyRound(imgAreaM2 > 0 ? vIndex / imgAreaM2 : 0.0, 4),
    x_index_per_m2: pyRound(imgAreaM2 > 0 ? xIndex / imgAreaM2 : 0.0, 4),
    mean_fissure_length_cm: pyRound(meanFissureLengthCm, 4),
    estimated_3d_side_area_cm2: analysis.estimatedSideArea3dCm2 ?? null,
    analyze_sides: Boolean(params.analyzeSides),
    refine_channels: Boolean(params.refineChannels),
    slider_kernel: Number(params.kernelCm ?? 0.05),
    slider_area: Number(params.minAreaCm2 ?? 0.15),
    slider_width: Number(params.minLineLengthCm ?? 0.05),
    show_mask: Boolean(overlays.fissures ?? true),
    show_ridge: Boolean(overlays.ridge ?? true),
    show_side: Boolean(overlays.side ?? true),
    show_spine: Boolean(overlays.fissureBottoms ?? true),
    extra_metadata: toPythonMetadata(run?.metadata ?? state.metadata),
    fissure_spine_pts: fissureBottomPtsOut,
    reddish_brown_detected: Boolean(analysis.reddishBrownDetected),
    rugosity_index: analysis.rugosityIndex ?? null,
    fissure_orientation_vector: analysis.fissureOrientationVector ?? null,
    depth_to_width_ratio: analysis.depthToWidthRatio ?? null,
    ridge_spine_pts: ridgeTopPtsOut,
    vx_records: vxRecordsOut,
    analysis_version: analysis.analysisVersion || 'v50-web',
    spine_settings: analysis.lineSettings || resolveLineSettings(),
  };
  if (state.pattern) {
    saved.pattern_analysis = state.pattern;
    saved.analysis_view = analysis.fissureMask && state.analysisView === 'fissure' ? 'fissure' : 'pattern';
    saved.pattern_layers = state.patternLayers ?? defaultLayers;
    // Keep the 4/a summary compatible with existing readers. The optional
    // 4/b snapshot uses the CSV field names at full measurement precision.
    // Loading always remeasures the objects against the stored mask and scale.
    if (saved.current_pxcm > 0) {
      const values = patternValues({
        ...state, imageInfo: { width: imgWidth, height: imgHeight }, pxPerCm: saved.current_pxcm,
      });
      saved.pattern_summary = Object.fromEntries(PATTERN_HEADERS.map((key, i) => [key, values[i] ?? null]));
    }
  }
  if (!modern) return saved;
  // v53 uses the unrounded result table instead of v50's cached scalar summaries.
  for (const key of ['fissure_count_per_m2','v_index_per_m2','x_index_per_m2','mean_fissure_length_cm']) delete saved[key];
  const cfg = saved.spine_settings;
  return {...saved,version:APP_VERSION,analysis_version:APP_VERSION,source_version:analysis.sourceVersion,
    analysis_status:analysis.status,show_ridge_spine:overlays.ridgeTops,show_vx:overlays.vxSegments,
    next_depth_id:analysis.nextDepthId,excluded_depth_records:analysis.excludedDepthRecords,
    verify_aspect:!!analysis.verifyAspect,fissure_pattern:analysis.network?.pattern ?? null,
    method:{revision:analysis.methodRevision,random_seed:analysis.randomSeed,spine_sample_step_cm:.025,direction_window_cm:.10,pattern_r2_min:.55,pattern_r4_min:.45,
      vertical_tolerance_deg:30,grid_tolerance_deg:22.5,x_tolerance_cm:cfg.SPINE_X_TOLERANCE_CM,
      v_excludes_x:cfg.SPINE_V_EXCLUDES_X,border_smoothing_cm:cfg.BORDER_SMOOTHING_CM},
    summary:analysis.status==='not_run' ? {} : resultRow(analysis),
  };
}

/**
 * Recompute summary statistics object from restored session state (matches fissurePipeline summary).
 *
 * @param {{
 *   imgWidth: number,
 *   imgHeight: number,
 *   pxPerCm: number|null,
 *   fissureMetrics: Array<object>,
 *   ridgeMaskData: Uint8Array|null,
 *   sideMaskData: Uint8Array|null,
 *   vIndex: number,
 *   xIndex: number,
 * }} args
 * @returns {object|null}
 */
export function buildSummaryFromRestored({
  imgWidth,
  imgHeight,
  pxPerCm,
  fissureMetrics,
  ridgeMaskData,
  sideMaskData,
  vIndex,
  xIndex,
  vIndexFissure = 0,
  xIndexFissure = 0,
  vIndexRidge = 0,
  xIndexRidge = 0,
}) {
  if (!fissureMetrics || fissureMetrics.length === 0) {
    return null;
  }

  const pxcm = pxPerCm ? pxPerCm : 1.0;
  const imgAreaCm2 = (imgHeight * imgWidth) / (pxcm * pxcm);
  const imgAreaM2 = imgAreaCm2 / 10000.0;
  const totalFissures = fissureMetrics.length;

  let totalFissureAreaCm2 = 0.0;
  let totalFissureLengthCm = 0.0;
  let sumMeanWidth = 0.0;
  let vertCount = 0;

  for (const m of fissureMetrics) {
    totalFissureAreaCm2 += m.area_cm2 || 0.0;
    totalFissureLengthCm += m.length_cm || 0.0;
    sumMeanWidth += m.mean_width_cm || 0.0;
    if (m.orientation_deg >= 45.0 && m.orientation_deg <= 135.0) {
      vertCount++;
    }
  }

  const meanFissureLengthCm = totalFissures > 0 ? totalFissureLengthCm / totalFissures : 0.0;
  const fissureCoveragePct = imgAreaCm2 > 0 ? (totalFissureAreaCm2 / imgAreaCm2) * 100.0 : 0.0;
  const meanFissureWidthCm = totalFissures > 0 ? sumMeanWidth / totalFissures : 0.0;
  const verticalOrientationRatioPct = totalFissures > 0 ? (vertCount / totalFissures) * 100.0 : 0.0;
  const fissureCountPerM2 = imgAreaM2 > 0 ? totalFissures / imgAreaM2 : 0.0;
  const vIndexPerM2 = imgAreaM2 > 0 ? vIndex / imgAreaM2 : 0.0;

  const ridgeAreaCm2 = ridgeMaskData ? countNonZeroUint8(ridgeMaskData) / (pxcm * pxcm) : 0.0;
  const ridgeCoveragePct = imgAreaCm2 > 0 ? (ridgeAreaCm2 / imgAreaCm2) * 100.0 : 0.0;
  const sideAreaCm2 = sideMaskData ? countNonZeroUint8(sideMaskData) / (pxcm * pxcm) : 0.0;
  const sideCoveragePct = imgAreaCm2 > 0 ? (sideAreaCm2 / imgAreaCm2) * 100.0 : 0.0;
  const xIndexPerM2 = imgAreaM2 > 0 ? xIndex / imgAreaM2 : 0.0;

  return {
    imgAreaCm2,
    imgAreaM2,
    totalFissures,
    fissureCountPerM2,
    totalFissureAreaCm2,
    meanFissureLengthCm,
    fissureCoveragePct,
    meanFissureWidthCm,
    verticalOrientationRatioPct,
    vIndex,
    vIndexPerM2,
    vIndexFissure,
    xIndexFissure,
    vIndexRidge,
    xIndexRidge,
    vIndexFissurePerM2: imgAreaM2 > 0 ? vIndexFissure / imgAreaM2 : 0.0,
    xIndexFissurePerM2: imgAreaM2 > 0 ? xIndexFissure / imgAreaM2 : 0.0,
    vIndexRidgePerM2: imgAreaM2 > 0 ? vIndexRidge / imgAreaM2 : 0.0,
    xIndexRidgePerM2: imgAreaM2 > 0 ? xIndexRidge / imgAreaM2 : 0.0,
    ridgeAreaCm2,
    ridgeCoveragePct,
    sideAreaCm2,
    sideCoveragePct,
    xIndex,
    xIndexPerM2,
  };
}

/**
 * Re-rasterise `ridge_skeleton` from `ridgeTopPtsList` (Python lines 3641–3648).
 * Works in pure JS (no OpenCV or DOM required) using thick disc-stamped segments.
 *
 * @param {Array<Array<[number, number]>>} ridgeTopPtsList
 * @param {number} width
 * @param {number} height
 * @param {number|null} pxPerCm
 * @returns {Uint8Array|null}
 */
export function rasterizeRidgeSkeleton(ridgeTopPtsList, width, height, pxPerCm) {
  if (!ridgeTopPtsList || ridgeTopPtsList.length === 0 || !width || !height) {
    return null;
  }
  const lineThickPx = pxPerCm ? Math.max(2, Math.round(pxPerCm * 0.07)) : 2;
  const radius = Math.max(0, Math.floor(lineThickPx / 2));
  const out = new Uint8Array(width * height);

  const stamp = (cx, cy) => {
    const r2 = radius * radius;
    const y0 = Math.max(0, cy - radius);
    const y1 = Math.min(height - 1, cy + radius);
    const x0 = Math.max(0, cx - radius);
    const x1 = Math.min(width - 1, cx + radius);
    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= r2 + 0.5) {
          out[y * width + x] = 255;
        }
      }
    }
  };

  for (const seg of ridgeTopPtsList) {
    if (!seg || seg.length < 2) continue;
    for (let i = 0; i < seg.length - 1; i++) {
      const x0 = Math.trunc(seg[i][0]);
      const y0 = Math.trunc(seg[i][1]);
      const x1 = Math.trunc(seg[i + 1][0]);
      const y1 = Math.trunc(seg[i + 1][1]);
      const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
      // Ignore corrupt segments before rasterizing. Migration flags their geometry.
      if (!Number.isFinite(steps) || steps > 2 * (width + height)) continue;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        stamp(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t));
      }
    }
  }

  return out;
}

/**
 * Encode an RGBA ImageData to PNG bytes using an offscreen HTMLCanvasElement.
 *
 * @param {ImageData} imageData
 * @returns {Promise<Uint8Array>}
 */
async function _encodeImageDataToPng(imageData) {
  const blob = await encodeImagePng(imageData);
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Encode a 1-channel binary/grayscale mask (Uint8Array) to PNG bytes.
 * Writes [v, v, v, 255] so Python `cv2.imdecode(..., cv2.IMREAD_GRAYSCALE)` reads exact `v`.
 *
 * @param {{ data: Uint8Array, width: number, height: number }} maskObj
 * @returns {Promise<Uint8Array>}
 */
async function _encodeMaskToPng(maskObj) {
  const { data, width, height } = maskObj;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let p = 0; p < data.length; p++) {
    const v = data[p];
    const idx = p * 4;
    rgba[idx] = v;
    rgba[idx + 1] = v;
    rgba[idx + 2] = v;
    rgba[idx + 3] = 255;
  }
  return _encodeImageDataToPng(new ImageData(rgba, width, height));
}

/**
 * Decode PNG bytes in browser to `{ element, objectUrl, imageData }`.
 *
 * @param {Uint8Array} pngBytes
 * @returns {Promise<{ element: HTMLImageElement, objectUrl: string, imageData: ImageData }>}
 */
async function _decodePngInBrowser(pngBytes) {
  const blob = new Blob([pngBytes], { type: 'image/png' });
  const objectUrl = URL.createObjectURL(blob);
  try {
    const element = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to decode PNG image from .bark archive.'));
      img.src = objectUrl;
    });
    checkDimensions(element.naturalWidth,element.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = element.naturalWidth;
    canvas.height = element.naturalHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Failed to create 2D context for PNG decoding.');
    ctx.drawImage(element, 0, 0);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    canvas.width = canvas.height = 0;
    return { element, objectUrl, imageData };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

/**
 * Decode a grayscale mask PNG into `{ data: Uint8Array, width, height }`.
 *
 * @param {Uint8Array} pngBytes
 * @returns {Promise<{ data: Uint8Array, width: number, height: number }>}
 */
async function _decodeMaskPngInBrowser(pngBytes) {
  const { objectUrl, imageData } = await _decodePngInBrowser(pngBytes);
  URL.revokeObjectURL(objectUrl);
  const { width, height, data: rgba } = imageData;
  const out = new Uint8Array(width * height);
  for (let p = 0; p < out.length; p++) {
    const idx = p * 4;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    out[p] = (r === g && g === b) ? r : Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  }
  return { data: out, width, height };
}

/**
 * Build a `.bark` ZIP archive Blob from the current application state.
 *
 * @param {object} state - Application state snapshot
 * @param {{ encodeImage?: Function, encodeMask?: Function }} [codecs]
 * @returns {Promise<Blob|Uint8Array>}
 */
export async function createBarkArchive(state, codecs = {}) {
  const imageData = state.imageData;
  if (!imageData) {
    throw new Error('No image loaded to save.');
  }

  const encodeImage = codecs.encodeImage || _encodeImageDataToPng;
  const encodeMask = codecs.encodeMask || _encodeMaskToPng;

  const zip = new JSZip();
  let expanded = 0;
  function add(name, bytes) {
    const size = bytes.size ?? bytes.byteLength;
    expanded += size;
    if (size > MAX_ZIP_BYTES || expanded > 192 * MiB)
      throw Error('Session exceeds the decompression limit.');
    zip.file(name, bytes);
  }
  add('image.png', await encodeImage(imageData));

  const analysis = state.analysis || {};
  const maskEntries = [
    ['fissure_mask.png', analysis.fissureMask],
    ['ridge_mask.png', analysis.ridgeMask],
    ['side_mask.png', analysis.sideMask],
    ['skeleton.png', analysis.fissureSkeleton],
    ['ridge_skeleton.png', analysis.ridgeSkeleton],
  ];
  for (const [fname, maskObj] of maskEntries) {
    if (maskObj && !maskObj.derived && maskObj.data && maskObj.width && maskObj.height) {
      add(fname, await encodeMask(maskObj));
    }
  }

  const sessionObj = buildSessionJson(state, imageData.width, imageData.height);
  const metadata = new TextEncoder().encode(JSON.stringify(sessionObj));
  if (metadata.length > 32 * MiB) throw Error('Session data exceeds the 32 MiB metadata limit.');
  add('session.json', metadata);

  const archive = await zip.generateAsync({
    type: codecs.outputType || 'blob',
    compression: 'DEFLATE',
  });
  if ((archive.size ?? archive.byteLength) > MAX_ZIP_BYTES)
    throw Error('Session exceeds the 128 MiB archive limit.');
  return archive;
}

/**
 * Trigger browser download of a `.bark` session archive.
 *
 * @param {object} state
 * @returns {Promise<string>} Downloaded filename
 */
export async function saveBarkSession(state) {
  if (!state?.image && !state?.imageData) {
    throw new Error('No image loaded to save.');
  }

  const blob = await createBarkArchive(state);
  const baseName = (state.imageInfo?.filename || 'bark_analysis').replace(/\.[^.]+$/, '');
  const filename = `${baseName}_session.bark`;

  downloadBlob(blob, filename);

  return filename;
}

/**
 * Parse and restore a `.bark` ZIP archive (from File, ArrayBuffer, or Uint8Array).
 *
 * @param {File|ArrayBuffer|Uint8Array} fileOrBuffer
 * @param {{ decodeImage?: Function, decodeMask?: Function }} [codecs]
 * @returns {Promise<object>} Restored session payload ready for AppState
 */
export async function decodeBarkArchive(fileOrBuffer, codecs = {}) {
  if ((fileOrBuffer.size ?? fileOrBuffer.byteLength) > MAX_ZIP_BYTES)
    throw Error('Session exceeds the 128 MiB archive limit.');
  let budget = 192 * MiB;
  // Bound decompression before assembling image and metadata buffers.
  function unpack(entry, max = MAX_ZIP_BYTES) {
    return new Promise((resolve,reject) => {
      const chunks = [];
      let size = 0;
      const stream = entry.internalStream('uint8array');
      stream.on('data', chunk => {
        size += chunk.length;
        budget -= chunk.length;
        if (size > max || budget < 0) {
          stream.pause();
          reject(Error('Session exceeds the decompression limit.'));
        } else chunks.push(chunk);
      }).on('error',reject).on('end',() => {
        const bytes = new Uint8Array(size);
        let offset = 0;
        for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.length; }
        resolve(bytes);
      }).resume();
    });
  }
  const decodeImage = codecs.decodeImage || _decodePngInBrowser;
  const decodeMask = codecs.decodeMask || _decodeMaskPngInBrowser;

  let zip;
  try {
    zip = await JSZip.loadAsync(fileOrBuffer);
  } catch (err) {
    throw new Error(`Invalid or corrupted .bark archive: ${err.message}`);
  }

  const imageEntry = zip.file('image.png');
  const sessionEntry = zip.file('session.json');
  if (!imageEntry) {
    throw new Error('Invalid .bark archive: missing image.png.');
  }
  if (!sessionEntry) {
    throw new Error('Invalid .bark archive: missing session.json.');
  }

  let session;
  try {
    const jsonText = new TextDecoder().decode(await unpack(sessionEntry, 32 * MiB));
    session = JSON.parse(jsonText);
  } catch (err) {
    throw new Error(`Invalid session.json in .bark archive: ${err.message}`);
  }

  const imgBytes = await unpack(imageEntry);
  const decodedImg = await decodeImage(imgBytes);
  try {
    return await restoreDecoded({decodedImg,decodeMask,unpack,zip,session,fileOrBuffer,imgBytes});
  } catch (error) {
    if (decodedImg.objectUrl) URL.revokeObjectURL(decodedImg.objectUrl);
    throw error;
  }
}

async function restoreDecoded({decodedImg,decodeMask,unpack,zip,session,fileOrBuffer,imgBytes}) {
  const loadOptionalMask = async (fname) => {
    const entry = zip.file(fname);
    if (!entry) return null;
    const bytes = await unpack(entry);
    return decodeMask(bytes);
  };

  const fissureMask = await loadOptionalMask('fissure_mask.png');
  const ridgeMask = await loadOptionalMask('ridge_mask.png');
  const sideMask = await loadOptionalMask('side_mask.png');
  let fissureSkeleton = await loadOptionalMask('skeleton.png');

  const imgW = decodedImg.imageData.width;
  const imgH = decodedImg.imageData.height;
  const pxPerCm = Number.isFinite(session.current_pxcm) && session.current_pxcm>0 ? session.current_pxcm : null;
  checkDimensions(imgW,imgH);
  if (pxPerCm) checkScale(imgW,pxPerCm);
  if (!pxPerCm && (fissureMask || session.analysis_status === 'ok' || session.fissure_depth_records?.length))
    throw Error('Missing image calibration in analyzed session.');
  if (restricted(session.pattern_analysis?.settings?.area) &&
      (!fissureMask || session.analysis_status === 'not_run')) {
    throw Error('Pattern analysis requires the selected 4/a mask.');
  }
  const fissureMetrics = Array.isArray(session.fissure_metrics) ? session.fissure_metrics : [];

  const fissureDepths = {};
  for (const [k, v] of Object.entries(session.fissure_depths || {})) {
    const nk = Number.parseInt(k, 10);
    fissureDepths[Number.isFinite(nk) ? nk : k] = v;
  }

  const fissureDepthRecords = Array.isArray(session.fissure_depth_records)
    ? session.fissure_depth_records
    : [];

  const fissureBottomPts = {};
  for (const [k, segs] of Object.entries(session.fissure_spine_pts || {})) {
    const nk = Number.parseInt(k, 10);
    fissureBottomPts[Number.isFinite(nk) ? nk : k] = (segs || []).map((seg) =>
      (seg || []).map((pt) => [Number(pt[0]), Number(pt[1])]),
    );
  }

  const ridgeTopPtsList = Array.isArray(session.ridge_spine_pts)
    ? session.ridge_spine_pts.map((seg) =>
        (seg || []).map((pt) => [Number(pt[0]), Number(pt[1])]),
      )
    : [];

  function raster(lines) {
    const data = rasterizeRidgeSkeleton(lines,imgW,imgH,pxPerCm);
    return data ? {data,width:imgW,height:imgH,derived:true} : null;
  }
  const ridgeSkeleton = await loadOptionalMask('ridge_skeleton.png') ?? raster(ridgeTopPtsList);
  fissureSkeleton ??= raster(Object.values(fissureBottomPts).flat());

  const eco = session.ecological_indices && typeof session.ecological_indices === 'object'
    ? session.ecological_indices
    : {};

  const vIndex = Number(session.v_index ?? 0);
  const xIndex = Number(session.x_index ?? 0);
  const vIndexFissure = Number(session.v_index_fissure ?? 0);
  const xIndexFissure = Number(session.x_index_fissure ?? 0);
  const vIndexRidge = Number(session.v_index_ridge ?? 0);
  const xIndexRidge = Number(session.x_index_ridge ?? 0);
  const vxRecords = session.vx_records ?? [];
  // Junctions are optional in older files. If present, both the hover and
  // drawing paths need usable positions before replacing the current photo.
  const position = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
  const arm = points => Array.isArray(points) && points.every(position);
  if (!Array.isArray(vxRecords) || !vxRecords.every(r =>
    ['fissure', 'ridge'].includes(r?.cls) && ['V', 'X'].includes(r.kind) &&
    Number.isSafeInteger(r.id) && r.id > 0 && (r.label == null || typeof r.label === 'string') &&
    arm(r.points) && r.points.length && Array.isArray(r.arms) && r.arms.every(arm))) {
    throw Error(t('error.sessionJunctions'));
  }

  const summary = buildSummaryFromRestored({
    imgWidth: imgW,
    imgHeight: imgH,
    pxPerCm,
    fissureMetrics,
    ridgeMaskData: ridgeMask?.data || null,
    sideMaskData: sideMask?.data || null,
    vIndex,
    xIndex,
    vIndexFissure,
    xIndexFissure,
    vIndexRidge,
    xIndexRidge,
  });

  // Read legacy 1.0-r3 sessions without changing their saved masks or revision.
  const fissureTone = session.fissure_tone === 'Reddish-brown (combined bark)'
    ? 'Reddish-brown' : session.fissure_tone ?? '';
  const rawPath = session.original_path || (fileOrBuffer?.name || 'session.bark');
  const displayFilename = rawPath.split(/[/\\]/).pop() || 'session.png';

  const pattern = restorePatterns(session.pattern_analysis, imgW, imgH, pxPerCm,
    samplingMask({ ridgeMask, fissureMask }, session.pattern_analysis?.settings?.area));
  // Older combined sessions opened in the pattern view. Honor a saved 4/a
  // selection only when that classification is actually available.
  const showFissures = fissureMask && session.analysis_status !== 'not_run' && session.analysis_view === 'fissure';
  return {
    session,
    rectification: restoreScales(session.rectification,imgW,imgH),
    pattern,
    analysisView: pattern && !showFissures ? 'pattern' : 'fissure',
    patternLayers: Object.fromEntries(Object.entries(defaultLayers).map(([key, fallback]) =>
      [key, typeof session.pattern_layers?.[key] === 'boolean' ? session.pattern_layers[key] : fallback])),
    image: decodedImg.element || null,
    imageObjectUrl: decodedImg.objectUrl || null,
    imageData: decodedImg.imageData,
    imageInfo: {
      filename: displayFilename,
      width: imgW,
      height: imgH,
      format: 'PNG',
      filesize: fileOrBuffer?.size ?? imgBytes.length,
    },
    pxPerCm,
    fissureTone,
    params: {
      kernelCm: Number(session.slider_kernel ?? 0.05),
      minAreaCm2: Number(session.slider_area ?? 0.15),
      minLineLengthCm: Number(session.slider_width ?? 0.05),
      analyzeSides: Boolean(session.analyze_sides ?? false),
      refineChannels: session.refine_channels === true,
    },
    overlays: {
      fissures: Boolean(session.show_mask ?? true),
      ridge: Boolean(session.show_ridge ?? true),
      side: Boolean(session.show_side ?? true),
      fissureBottoms: Boolean(session.show_spine ?? true),
      ridgeTops: session.show_ridge_spine ?? true,
      vxSegments: session.show_vx ?? false,
    },
    metadata: fromPythonMetadata(session.extra_metadata),
    analysis: {
      fissureMask,
      ridgeMask,
      sideMask,
      fissureSkeleton,
      ridgeSkeleton,
      ridgeTopPtsList,
      intermediateMasks: null,
      fissureBottomPts,
      fissureMetrics,
      fissureDepths,
      fissureDepthRecords,
      estimatedSideArea3dCm2: session.estimated_3d_side_area_cm2 ?? null,
      xIndex,
      vIndex,
      vIndexFissure,
      xIndexFissure,
      vIndexRidge,
      xIndexRidge,
      vxRecords,
      analysisVersion: session.analysis_version ?? null,
      lineSettings: session.spine_settings ?? null,
      reddishBrownDetected: Boolean(session.reddish_brown_detected ?? false),
      rugosityIndex: session.rugosity_index ?? eco.rugosity_index ?? null,
      fissureOrientationVector: session.fissure_orientation_vector ?? eco.fissure_orientation_vector ?? null,
      depthToWidthRatio: session.depth_to_width_ratio ?? eco.depth_to_width_ratio ?? null,
      summary,
      paramsUsed: {
        pxPerCm,
        fissureTone,
        kernelCm: Number(session.slider_kernel ?? 0.05),
        minAreaCm2: Number(session.slider_area ?? 0.15),
        minLineLengthCm: Number(session.slider_width ?? 0.05),
        analyzeSides: Boolean(session.analyze_sides ?? false),
        refineChannels: session.refine_channels === true,
      },
      timingMs: null,
    },
  };
}

function restoreScales(saved,width,height) {
  if (!saved) return undefined;
  const point = q => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite) &&
    q[0] >= 0 && q[0] < width && q[1] >= 0 && q[1] < height;
  const list = a => Array.isArray(a) && a.every(point);
  const line = l => list(l?.points) && list(l.polyline) && l.polyline.length >= 2 && Array.isArray(l.cmCoords);
  const {lines=[],currentLine=null,tempPolyline=[],locked=false,sensitivity=70} = saved;
  if (!Array.isArray(lines) || lines.length > 2 || !lines.every(l => line(l) &&
      l.points.length >= 2 && l.points.length === l.cmCoords.length &&
      l.cmCoords.every((cm, i) => Number.isFinite(cm) && (!i || cm > l.cmCoords[i-1]))) ||
      (currentLine && !line(currentLine)) || !list(tempPolyline) || !(sensitivity>=1 && sensitivity<=100))
    throw Error('Invalid saved calibration.');
  const singleScale = ['above','below'].includes(saved.singleScale) ? saved.singleScale : null;
  return {lines,currentLine,tempPolyline,locked:!!locked,sensitivity,singleScale};
}

// Migration remeasures stored geometry in the worker. Never classify or smooth it again.
export async function loadBarkSession(fileOrBuffer, codecs = {}) {
  const {session:s,...state} = await decodeBarkArchive(fileOrBuffer,codecs);
  const a = state.analysis;
  const sourceVersion = s.source_version ?? ('legacy (file tag '+(s.version ?? 'unknown')+')');
  const verifyAspect = s.verify_aspect ?? (!['53.0', APP_VERSION].includes(s.version) && state.metadata.orientation==='North');
  if (!state.pxPerCm || s.analysis_status==='not_run' || (!s.analysis_status && !a.fissureMask)) {
    state.analysis = {...getInitialAnalysisState(),sourceVersion,verifyAspect};
    return state;
  }
  if (!a.fissureDepthRecords.length) {
    a.fissureDepthRecords = Object.entries(a.fissureDepths).map(([id,depth_cm])=>({id,depth_cm}));
  }
  const stored = {...a,sourceVersion,status:s.analysis_status,
    methodRevision:s.method?.revision,randomSeed:s.method?.random_seed,
    nextDepthId:Number.isSafeInteger(s.next_depth_id) && s.next_depth_id>0 ? s.next_depth_id : 1,
    excludedDepthRecords:Array.isArray(s.excluded_depth_records) ? s.excluded_depth_records : []};
  if (s.method?.v_excludes_x != null) {
    stored.lineSettings = {...stored.lineSettings,SPINE_V_EXCLUDES_X:s.method.v_excludes_x};
  }
  try {
    let pipeline = codecs.pipeline;
    if (!pipeline) {
      await initAnalysisWorker();
      pipeline = runFissureAnalysisInWorker;
    }
    const result = await pipeline(state.imageData,{...snapshotRun(state),stored});
    state.analysis = {...getInitialAnalysisState(),...result,verifyAspect};
    // A corrupt saved partition can be rejected by the measurement worker
    // even when the PNG itself was valid. Never report whole-image totals.
    if (restricted(state.pattern?.settings.area) && !areaAvailable(state, state.pattern.settings)) {
      throw Error('Pattern analysis requires the selected 4/a mask.');
    }
    if (state.pattern && !state.analysis.fissureMask) state.analysisView = 'pattern';
    return state;
  } catch (error) {
    if (state.imageObjectUrl) URL.revokeObjectURL(state.imageObjectUrl);
    throw error;
  }
}
