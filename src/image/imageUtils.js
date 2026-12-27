/**
 * image/imageUtils.js — ImageData extraction & binary mask canvas helpers
 *
 * Bridges browser HTMLImageElement / Canvas API with pure Uint8Array/ImageData
 * buffers passed to the scientific Web Worker.
 *
 * @module image/imageUtils
 */

/**
 * Extract full-resolution RGBA ImageData from a decoded HTMLImageElement
 * without modifying the original element.
 *
 * @param {HTMLImageElement} imageEl
 * @returns {ImageData}
 */
export function extractImageData(imageEl) {
  const width = imageEl.naturalWidth || imageEl.width;
  const height = imageEl.naturalHeight || imageEl.height;

  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;

  const ctx = offscreen.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Failed to create 2D context for image data extraction.');
  }

  try {
    ctx.drawImage(imageEl, 0, 0, width, height);
    return ctx.getImageData(0, 0, width, height);
  } finally {
    // Release the backing store promptly on browsers with a canvas memory cap.
    offscreen.width = offscreen.height = 0;
  }
}

/**
 * Bake a binary Uint8Array mask (0 / 255) into an offscreen HTMLCanvasElement
 * filled with a solid RGBA color where mask > 0 (transparent elsewhere).
 *
 * @param {Uint8Array} maskData
 * @param {number} width
 * @param {number} height
 * @param {[number, number, number, number]} rgba - [R, G, B, A] (0..255)
 * @returns {HTMLCanvasElement|null}
 */
export function maskToOverlayCanvas(maskData, width, height, rgba) {
  if (!maskData || !width || !height || maskData.length !== width * height) {
    return null;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const imgData = ctx.createImageData(width, height);
  const out = imgData.data;
  const [r, g, b, a] = rgba;

  for (let p = 0; p < maskData.length; p++) {
    if (maskData[p] > 0) {
      const idx = p * 4;
      out[idx] = r;
      out[idx + 1] = g;
      out[idx + 2] = b;
      out[idx + 3] = a;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

/**
 * Encode a temporary canvas and promptly release its backing store. WebKit
 * can return a null Blob even when the canvas has nonzero dimensions.
 * Keep the more memory-intensive data URL path exclusive to that case.
 */
export async function encodeCanvasPng(canvas) {
  try {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (blob?.size) return blob;
    const url = canvas.toDataURL('image/png');
    const prefix = 'data:image/png;base64,';
    if (!url.startsWith(prefix) || url.length === prefix.length) {
      throw new Error('PNG encoding failed.');
    }
    const base64 = url.slice(prefix.length);
    const bytes = Uint8Array.fromBase64
      ? Uint8Array.fromBase64(base64)
      : Uint8Array.from(atob(base64), ch => ch.charCodeAt(0));
    return new Blob([bytes], {type:'image/png'});
  } finally {
    canvas.width = canvas.height = 0;
  }
}

/** Encode working pixels without retaining another full-size canvas. */
export async function encodeImagePng(imageData) {
  const canvas = document.createElement('canvas');
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  if (!ctx) throw new Error('Failed to create 2D context for PNG encoding.');
  ctx.putImageData(imageData, 0, 0);
  return encodeCanvasPng(canvas);
}

/**
 * Convert an RGBA ImageData buffer into a decoded HTMLImageElement + objectUrl
 * (used after crop or rectification replaces the working image).
 *
 * @param {ImageData} imageData
 * @returns {Promise<{ element: HTMLImageElement, objectUrl: string }>}
 */
export async function imageDataToHtmlImage(imageData) {
  const blob = await encodeImagePng(imageData);
  const objectUrl = URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ element: img, objectUrl });
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to decode transformed working image.'));
    };
    img.src = objectUrl;
  });
}
