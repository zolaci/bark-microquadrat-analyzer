import { detectPatterns } from './detect.js';

self.onmessage = async ({ data: { image, scale, settings, examples, areaMask } }) => {
  try {
    const result = await detectPatterns(image, scale, settings, examples,
      percent => self.postMessage({ percent }), areaMask);
    self.postMessage({ result });
  } catch (error) {
    self.postMessage({ error: error.message || 'Detection failed' });
  }
};
