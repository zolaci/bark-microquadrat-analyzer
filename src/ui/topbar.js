/**
 * ui/topbar.js — Top bar UI controller
 *
 * Handles:
 *  - Application status indicator (dot + text).
 *  - Language selector buttons.
 *  - Top-bar action buttons (delegating to callbacks).
 *  - Zoom display in toolbar.
 *  - Cursor coordinates in toolbar.
 *
 * @module ui/topbar
 */

import { t, setLanguage, onLanguageChange, applyTranslationsToDOM } from '../i18n/index.js';
import { getState }  from '../state/AppState.js';

// ─────────────────────────────────────────────────────────────────────────────
// Initialisation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * @typedef {Object} TopBarCallbacks
 * @property {() => void} onLoadRaw
 * @property {() => void} onLoadRectified
 * @property {() => void} onLoadSession
 * @property {() => void} onSaveSession
 * @property {() => void} onExportCsv
 * @property {() => void} onExportCanvas
 * @property {() => void} onMergeCsv
 */

/**
 * Initialise the top bar.
 *
 * @param {TopBarCallbacks} callbacks
 */
export function initTopBar(callbacks) {
  _initLangSelector();
  _initButtons(callbacks);
  _initLanguageReaction();
}

// ─────────────────────────────────────────────────────────────────────────────
// Language selector
// ─────────────────────────────────────────────────────────────────────────────

function _initLangSelector() {
  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lang = btn.dataset.lang;
      if (!lang) return;
      setLanguage(lang);
    });
  });
}

function _initLanguageReaction() {
  onLanguageChange((lang) => {
    // Update active state on language buttons
    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lang === lang);
    });
    // Re-apply translations to all data-i18n elements
    applyTranslationsToDOM();
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Buttons
// ─────────────────────────────────────────────────────────────────────────────

function _initButtons(cb) {
  _bind('btn-load-raw',       cb.onLoadRaw);
  _bind('btn-load-rectified', cb.onLoadRectified);
  _bind('btn-load-session',   cb.onLoadSession);
  _bind('btn-save-session',   cb.onSaveSession);
  _bind('btn-export-csv',     cb.onExportCsv);
  _bind('btn-help',           cb.onHelp);
  _bind('btn-about',          cb.onAbout);
}

function _bind(id, handler) {
  document.getElementById(id)?.addEventListener('click', handler);
}

// ─────────────────────────────────────────────────────────────────────────────
// Status indicator (Python: set_status / calstatus)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Set the top bar status dot and text.
 *
 * @param {'idle'|'working'|'ok'|'warn'|'error'} state
 * @param {string} [message]
 */
export function setStatusIndicator(state, message) {
  const dot  = document.getElementById('status-dot');
  const text = document.getElementById('status-text');

  if (dot) {
    dot.className = `dot dot-${state}`;
  }

  if (text && message !== undefined) {
    text.textContent = message;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Canvas toolbar: zoom display & cursor coords
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Update the zoom level display.
 *
 * @param {string} zoomText - e.g. "85%"
 */
export function setZoomDisplay(zoomText) {
  const el = document.getElementById('zoom-level-display');
  if (el) el.textContent = zoomText;
}

/**
 * Update cursor position coordinates in the toolbar.
 *
 * @param {number|null} imgX - Image x coordinate (null = outside image).
 * @param {number|null} imgY - Image y coordinate.
 */
export function setCursorDisplay(imgX, imgY) {
  const el = document.getElementById('cursor-coords');
  if (!el) return;

  if (imgX === null || imgY === null || !Number.isFinite(imgX)) {
    el.textContent = '—';
    el.classList.add('dimmed');
    return;
  }

  const { pxPerCm } = getState();

  if (pxPerCm) {
    const xCm = (imgX / pxPerCm).toFixed(2);
    const yCm = (imgY / pxPerCm).toFixed(2);
    el.textContent = `x: ${xCm} cm  y: ${yCm} cm  (${Math.round(imgX)}, ${Math.round(imgY)} px)`;
  } else {
    el.textContent = `x: ${Math.round(imgX)} px  y: ${Math.round(imgY)} px`;
  }

  el.classList.remove('dimmed');
}

/**
 * Enable or disable the zoom toolbar buttons.
 *
 * @param {boolean} enabled
 */
export function setZoomControlsEnabled(enabled) {
  ['btn-zoom-in', 'btn-zoom-out', 'btn-zoom-reset', 'btn-zoom-box'].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = !enabled;
  });
}

/**
 * Enable or disable file-related action buttons in the top bar.
 *
 * @param {{ saveSession?: boolean, exportCsv?: boolean }} flags
 */
export function setTopBarButtonStates(flags) {
  if (flags.saveSession !== undefined) {
    _setDisabled('btn-save-session', !flags.saveSession);
  }
  if (flags.exportCsv !== undefined) {
    _setDisabled('btn-export-csv', !flags.exportCsv);
  }
}

function _setDisabled(id, disabled) {
  const el = document.getElementById(id);
  if (el) el.disabled = disabled;
}

// ─────────────────────────────────────────────────────────────────────────────
// Canvas statusbar
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Update the canvas status bar text.
 *
 * @param {string} text
 */
export function setCanvasStatus(text) {
  const el = document.getElementById('canvas-status-text');
  if (el) el.textContent = text;
}
