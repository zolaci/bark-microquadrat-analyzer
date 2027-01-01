import { checkScale } from '../algorithms/limits.js';
import { isSupportedFormat, loadImageFile } from '../image/ImageLoader.js';
import { extractImageData, imageDataToHtmlImage } from '../image/imageUtils.js';
import { newWorkspace } from '../state/AppState.js';
import { loadBarkSession } from './session.js';
import { t } from '../i18n/index.js';

export const sessionFile = file => /\.bark$/i.test(file.name);

export function releaseImage(state) {
  if (state?.imageObjectUrl) URL.revokeObjectURL(state.imageObjectUrl);
}

// Keep only the visible HTML image. Blob-backed pixels let the browser
// reclaim decoded buffers without uploading anything or using site storage.
// Keep mask values lossless and preserve crop undo and unfinished scale traces.
function storePixels(pixels) {
  if (!pixels) return null;
  const { width, height, data } = pixels;
  return { width, height, bytes: new Blob([data]) };
}

async function pixelsFrom(saved) {
  if (!saved) return null;
  return new ImageData(new Uint8ClampedArray(await saved.bytes.arrayBuffer()), saved.width, saved.height);
}

export function parkWorkspace(state) {
  const { imageInfo, pxPerCm, overlays, params, analysis, metadata, pattern, patternLayers,
    analysisView, rectification, crop, samplePlan, fissureTone, view } = state;
  return { imageInfo, pxPerCm, overlays, params, analysis, metadata, pattern, patternLayers,
    analysisView, samplePlan, fissureTone, view: { ...view, zoomBoxActive: false },
    rectification: { ...rectification, calibRef1Idx: null, calibRef2Idx: null },
    imageData: storePixels(state.imageData),
    crop: { ...crop, undoImageData: storePixels(crop.undoImageData) } };
}

export async function readWorkspace(entry, defaults) {
  const state = newWorkspace();
  if (entry.saved) {
    const saved = entry.saved;
    const imageData = await pixelsFrom(saved.imageData);
    const undoImageData = await pixelsFrom(saved.crop.undoImageData);
    const { element, objectUrl } = await imageDataToHtmlImage(imageData);
    return { ...state, ...saved, image: element, imageObjectUrl: objectUrl, imageData,
      crop: { ...saved.crop, undoImageData } };
  }
  const { file, widthCm, plan, patternSample } = entry;
  if (sessionFile(file)) {
    const restored = await loadBarkSession(file);
    return { ...state, ...restored, rectification: { ...state.rectification,
      locked: !!restored.pxPerCm, ...restored.rectification } };
  }
  if (!isSupportedFormat(file)) throw Error(t('toast.formatUnsupported'));
  const loaded = await loadImageFile(file);
  try {
    const pxPerCm = widthCm ? loaded.info.width / widthCm : null;
    if (widthCm) checkScale(loaded.info.width, pxPerCm);
    const params = { ...defaults.params };
    if (plan) params.analyzeSides = plan.sides;
    return { ...state, params, overlays: { ...defaults.overlays },
      image: loaded.element, imageInfo: loaded.info, imageObjectUrl: loaded.objectUrl,
      imageData: loaded.imageData || extractImageData(loaded.element), pxPerCm,
      samplePlan: plan ?? null, fissureTone: plan?.tone ?? '',
      analysisView: patternSample ? 'pattern' : 'fissure',
      rectification: { ...state.rectification, locked: !!pxPerCm } };
  } catch (error) {
    if (loaded.objectUrl) URL.revokeObjectURL(loaded.objectUrl);
    throw error;
  }
}

// Distinct source paths may share a stem, including a photo and its session.
export function outputNames(entries) {
  const used = new Set();
  return entries.map(({ file }) => {
    const base = file.name.replace(/\.[^.]+$/, '') || 'bark';
    let name = base, n = 2;
    while (used.has(name.toLowerCase())) name = base + '_' + n++;
    used.add(name.toLowerCase());
    return name;
  });
}
