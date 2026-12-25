import {setCanvasStatus} from './guide.js';
/**
 * ui/toast.js — Toast notification system
 *
 * Provides non-blocking, auto-dismissing notifications.
 * Uses a container appended to <body>.
 *
 * @module ui/toast
 */

/** @type {HTMLElement|null} */
let _container = null;

function _getContainer() {
  if (!_container) {
    _container = document.createElement('div');
    _container.id = 'toast-container';
    document.body.appendChild(_container);
  }
  return _container;
}

/**
 * Show a toast notification.
 *
 * @param {string}  message
 * @param {'info'|'success'|'warn'|'error'} [kind='info']
 * @param {number}  [durationMs=3500]
 */
export function toast(message, kind = 'info', durationMs = 3500) {
  if (kind==='error') setCanvasStatus(message);
  const container = _getContainer();

  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message;

  container.appendChild(el);

  // Auto-remove
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.3s ease';
    setTimeout(() => el.remove(), 350);
  }, durationMs);
}

export const notify = {
  info:    (msg, ms) => toast(msg, 'info',    ms),
  success: (msg, ms) => toast(msg, 'success', ms),
  warn:    (msg, ms) => toast(msg, 'warn',    ms),
  error:   (msg, ms) => toast(msg, 'error',   ms ?? 5000),
};
