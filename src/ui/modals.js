/**
 * ui/modals.js — Modal dialog helpers
 *
 * Provides generic promise-based modal dialogs used by the application.
 * All dialogs are built programmatically to avoid template coupling.
 *
 * @module ui/modals
 */

import { t } from '../i18n/index.js';

// ─────────────────────────────────────────────────────────────────────────────
// Generic helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Create and display a modal overlay, returning a promise that resolves
 * when the user submits or rejects when they cancel.
 *
 * @param {(container: HTMLElement) => Promise<any>} builder
 * @returns {Promise<any>}
 */
function _showModal(builder) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  document.body.appendChild(overlay);

  const dismiss = () => {
    overlay.remove();
  };

  // Close on overlay click (outside modal)
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) dismiss();
  });

  return builder(overlay).finally(() => {
    // Ensure cleanup if builder resolves/rejects
    if (overlay.parentNode) overlay.remove();
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Pre-rectified image width dialog
// Python equivalent: simpledialog.askfloat("Image Scale Calibration", ...)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Ask the user for the width of a pre-rectified image in centimetres.
 *
 * @returns {Promise<number>} Resolves with the entered width in cm.
 *                            Rejects if the user cancels.
 */
export function askImageWidthCm() {
  return _showModal((overlay) => {
    return new Promise((resolve, reject) => {
      const modal = document.createElement('div');
      modal.className = 'modal';
      modal.innerHTML = `
        <div class="modal-header">${t('modal.loadRectified.title')}</div>
        <div class="modal-body">
          <p class="info-placeholder">${t('modal.loadRectified.prompt')}</p>
          <label>
            ${t('modal.loadRectified.label')}
            <input type="number" id="modal-width-input"
                   min="0.1" max="10000" step="0.1" value=""
                   autocomplete="off" />
          </label>
        </div>
        <div class="modal-footer">
          <button class="modal-btn cancel" id="modal-cancel">${t('modal.cancel')}</button>
          <button class="modal-btn primary" id="modal-ok">${t('modal.ok')}</button>
        </div>
      `;

      overlay.appendChild(modal);

      const input    = modal.querySelector('#modal-width-input');
      const okBtn    = modal.querySelector('#modal-ok');
      const cancelBtn= modal.querySelector('#modal-cancel');

      // Auto-focus the input
      requestAnimationFrame(() => input.focus());

      const submit = () => {
        const val = parseFloat(input.value);
        if (!Number.isFinite(val) || val <= 0) {
          input.style.borderColor = 'var(--color-status-error)';
          input.focus();
          return;
        }
        resolve(val);
      };

      okBtn.addEventListener('click', submit);
      cancelBtn.addEventListener('click', () => reject(new Error('User cancelled')));
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') submit();
        if (e.key === 'Escape') {
          e.preventDefault();
          reject(new Error('User cancelled'));
        }
      });
    });
  });
}
