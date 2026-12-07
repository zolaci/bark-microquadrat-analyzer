/**
 * utils/index.js — General-purpose utility functions
 *
 * @module utils
 */

// ─────────────────────────────────────────────────────────────────────────────
// Math helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Clamp a value between min and max.
 *
 * @param {number} val
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

/**
 * Round to a given number of decimal places.
 *
 * @param {number} val
 * @param {number} [decimals=4]
 * @returns {number}
 */
export function round(val, decimals = 4) {
  const f = Math.pow(10, decimals);
  return Math.round(val * f) / f;
}

// ─────────────────────────────────────────────────────────────────────────────
// DOM helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Convenience querySelector that throws if the element is not found.
 *
 * @template {Element} T
 * @param {string} selector
 * @param {Document|Element} [root=document]
 * @returns {T}
 */
export function qs(selector, root = document) {
  const el = root.querySelector(selector);
  if (!el) throw new Error(`Element not found: ${selector}`);
  return /** @type {T} */ (el);
}

/**
 * Set an element's disabled property.
 *
 * @param {string}  id
 * @param {boolean} disabled
 */
export function setDisabled(id, disabled) {
  const el = document.getElementById(id);
  if (el) el.disabled = disabled;
}

/**
 * Toggle the 'hidden' class on an element.
 *
 * @param {string|HTMLElement} idOrEl
 * @param {boolean} hidden
 */
export function setHidden(idOrEl, hidden) {
  const el = typeof idOrEl === 'string' ? document.getElementById(idOrEl) : idOrEl;
  if (!el) return;
  el.classList.toggle('hidden', hidden);
}

// ─────────────────────────────────────────────────────────────────────────────
// File helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Programmatically open a file picker and return the selected File.
 * Returns null if the user cancels.
 *
 * @param {HTMLInputElement} inputEl
 * @param {string} [accept]
 * @returns {Promise<File|null>}
 */
export function openFilePicker(inputEl, accept) {
  return new Promise((resolve) => {
    if (accept) inputEl.accept = accept;
    inputEl.value = ''; // reset so the same file can be re-selected

    const onChange = () => {
      inputEl.removeEventListener('change', onChange);
      resolve(inputEl.files?.[0] ?? null);
    };

    inputEl.addEventListener('change', onChange);
    inputEl.click();
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Miscellaneous
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Generate a default output filename with a timestamp and suffix.
 *
 * @param {string} baseName   - Base name (without extension)
 * @param {string} suffix     - Suffix (e.g. 'results', 'session')
 * @param {string} ext        - Extension (without dot)
 * @returns {string}
 */
export function makeOutputFilename(baseName, suffix, ext) {
  const clean = (baseName || 'bark').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${clean}_${suffix}.${ext}`;
}
