import { samplingMask } from './area.js';
import { withDetections } from './model.js';
import { patternResults } from './results.js';

// Both the interactive and batch paths keep the source pixels available for
// display and session export. Each worker handles one image and no other job.
export async function searchPatterns(state, pattern, { signal, onProgress } = {}) {
  const { imageData, pxPerCm, analysis } = state;
  const { settings } = pattern;
  const examples = pattern.objects.filter(o => o.status !== 'pending');
  const worker = new Worker(new URL('./detection.worker.js', import.meta.url), { type: 'module' });
  let cancel;
  try {
    const result = await new Promise((resolve, reject) => {
      cancel = () => reject(new DOMException('Stopped', 'AbortError'));
      signal?.addEventListener('abort', cancel, { once: true });
      worker.onmessage = ({ data }) => {
        if (data.error) reject(new Error(data.error));
        else if (data.result) resolve(data.result);
        else onProgress?.(data.percent);
      };
      worker.onerror = worker.onmessageerror = e => reject(new Error(e.message || 'Pattern worker failed'));
      worker.postMessage({
        image: { data: imageData.data, width: imageData.width, height: imageData.height },
        scale: pxPerCm, settings, examples,
        areaMask: samplingMask(analysis, settings.area),
      });
    });
    const updated = withDetections(pattern, result, imageData.width, imageData.height);
    patternResults({ ...state, pattern: updated });
    return updated;
  } finally {
    signal?.removeEventListener('abort', cancel);
    worker.terminate();
  }
}
