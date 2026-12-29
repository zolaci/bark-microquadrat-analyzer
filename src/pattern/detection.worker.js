import { detectPatterns } from './detect.js';

self.onmessage = async ({ data: { image, scale, settings, examples, ridgeMask } }) => {
  try {
    const result = await detectPatterns(image, scale, settings, examples,
      percent => self.postMessage({ percent }), ridgeMask);
    self.postMessage({ result });
  } catch (error) {
    self.postMessage({ error: error.message || 'Detection failed' });
  }
};
