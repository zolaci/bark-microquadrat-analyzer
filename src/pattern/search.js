import { t } from '../i18n/index.js';
import { samplingMask } from './area.js';
import { withDetections } from './model.js';
import { patternResults } from './results.js';

// Both the interactive and batch paths keep the source pixels available for
// display and session export. Each worker handles one image and no other job.
export async function searchPatterns(state, pattern, { signal, onProgress } = {}) {
  const stopped = () => new DOMException('Stopped', 'AbortError');
  if (signal?.aborted) throw stopped();
  const { imageData, pxPerCm, analysis } = state;
  const { settings } = pattern;
  const examples = pattern.objects.filter(o => o.status !== 'pending');
  const worker = new Worker(new URL('./detection.worker.js', import.meta.url), { type: 'module' });
  let cancel, timeout;
  try {
    const result = await new Promise((resolve, reject) => {
      // A discarded worker need not emit an error. In particular a batch
      // must be able to report a stalled image and move on to the next one.
      const watch = () => {
        clearTimeout(timeout);
        timeout = setTimeout(() => reject(new DOMException(t('pattern.timeout'), 'TimeoutError')), 5 * 60_000);
      };
      watch();
      cancel = () => reject(stopped());
      signal?.addEventListener('abort', cancel, { once: true });
      worker.onmessage = ({ data }) => {
        if (signal?.aborted) return;
        if (data?.error) reject(new Error(data.error));
        else if (data?.result) resolve(data.result);
        else if (Number.isFinite(data?.percent)) {
          watch();
          onProgress?.(data.percent);
        } else reject(new Error(t('pattern.failed')));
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
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
    worker.onmessage = worker.onerror = worker.onmessageerror = null;
    worker.terminate();
  }
}
