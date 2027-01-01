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

// A full-resolution width map alone can be as large as the original RGBA
// photo. Park these buffers with the pixels, retaining their numerical types.
const masks = ['fissureMask', 'ridgeMask', 'sideMask', 'fissureSkeleton', 'ridgeSkeleton'];
function packAnalysis(analysis) {
  const packed = { ...analysis };
  const fields = [];
  function store(path, key) {
    const target = path ? packed[path] : packed;
    const values = target[key];
    if (!ArrayBuffer.isView(values)) return;
    fields.push({ path, key, type: values.constructor });
    target[key] = new Blob([values]);
  }
  store(null, 'widthMap');
  for (const key of masks) {
    if (!analysis[key]) continue;
    packed[key] = { ...analysis[key] };
    store(key, 'data');
  }
  if (analysis.intermediateMasks) {
    packed.intermediateMasks = { ...analysis.intermediateMasks };
    for (const key of Object.keys(packed.intermediateMasks)) store('intermediateMasks', key);
  }
  return { packed, fields };
}

export function parkWorkspace(state) {
  const { imageInfo, pxPerCm, overlays, params, analysis, metadata, pattern, patternLayers,
    analysisView, rectification, crop, samplePlan, fissureTone, view } = state;
  const { packed, fields } = packAnalysis(analysis);
  return { imageInfo, pxPerCm, overlays, params, analysis:packed, fields, metadata, pattern, patternLayers,
    analysisView, samplePlan, fissureTone, view: { ...view, zoomBoxActive: false },
    rectification: { ...rectification, calibRef1Idx: null, calibRef2Idx: null },
    imageData: storePixels(state.imageData),
    crop: { ...crop, undoImageData: storePixels(crop.undoImageData) } };
}

export async function readWorkspace(entry, defaults) {
  const state = newWorkspace();
  if (entry.saved) {
    const {fields, ...saved} = entry.saved;
    const analysis = { ...saved.analysis };
    for (const {path, key, type} of fields) {
      if (path && analysis[path] === saved.analysis[path]) analysis[path] = { ...analysis[path] };
      const target = path ? analysis[path] : analysis;
      target[key] = new type(await target[key].arrayBuffer());
    }
    const imageData = await pixelsFrom(saved.imageData);
    const undoImageData = await pixelsFrom(saved.crop.undoImageData);
    const { element, objectUrl } = await imageDataToHtmlImage(imageData);
    return { ...state, ...saved, analysis, image: element, imageObjectUrl: objectUrl, imageData,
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
