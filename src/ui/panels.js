/**
 * ui/panels.js — Left and right panel UI controllers
 *
 * Handles:
 *  - Collapsible section open/close behaviour.
 *  - Overlay toggle checkboxes.
 *  - Image info display.
 *  - Workflow step navigation highlighting.
 *  - Statistics panel update.
 *  - Scale/calibration status display.
 *
 * @module ui/panels
 */

import { getState, setState, subscribe } from '../state/AppState.js';
import { t }                             from '../i18n/index.js';
import { formatFileSize }                from '../image/ImageLoader.js';

// ─────────────────────────────────────────────────────────────────────────────
// Initialisation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Initialise all panel behaviours.
 * Call once after DOM is ready.
 */
export function initPanels() {
  _initCollapsibles();
  _initOverlayToggles();
  _subscribeToState();
}

// ─────────────────────────────────────────────────────────────────────────────
// Collapsible sections
// ─────────────────────────────────────────────────────────────────────────────

function _initCollapsibles() {
  document.querySelectorAll('.collapsible-section').forEach((section) => {
    const header = section.querySelector('.section-header');
    const body   = section.querySelector('.section-body');
    const arrow  = header?.querySelector('.section-arrow');
    if (!header || !body) return;

    header.addEventListener('click', () => {
      const isExpanded = header.getAttribute('aria-expanded') === 'true';
      _setExpanded(header, body, arrow, !isExpanded);
    });
  });
}

/**
 * @param {HTMLElement} header
 * @param {HTMLElement} body
 * @param {HTMLElement|null} arrow
 * @param {boolean} expand
 */
function _setExpanded(header, body, arrow, expand) {
  header.setAttribute('aria-expanded', String(expand));
  body.style.display = expand ? '' : 'none';
  if (arrow) arrow.textContent = expand ? '▼' : '►';
}

// ─────────────────────────────────────────────────────────────────────────────
// Overlay toggles
// ─────────────────────────────────────────────────────────────────────────────

function _initOverlayToggles() {
  const mapping = {
    'toggle-fissures':     'fissures',
    'toggle-ridge':        'ridge',
    'toggle-side':         'side',
    'toggle-spines':       'spines',
    'toggle-ridge-spines': 'ridgeSpines',
  };

  for (const [id, key] of Object.entries(mapping)) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.addEventListener('change', () => {
      setState({ overlays: { [key]: el.checked } });
    });
  }

  document.getElementById('btn-toggle-all-overlays')
    ?.addEventListener('click', () => {
      const { overlays } = getState();
      const anyOn = Object.values(overlays).some(Boolean);
      const newVal = !anyOn;
      setState({
        overlays: {
          fissures:    newVal,
          ridge:       newVal,
          side:        newVal,
          spines:      newVal,
          ridgeSpines: newVal,
        },
      });
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// Image info panel
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Update the image info block in the left panel.
 *
 * @param {import('../image/ImageLoader').ImageInfo|null} info
 */
export function updateImageInfo(info) {
  const empty = document.getElementById('image-info-empty');
  const list  = document.getElementById('image-info-list');
  const clearBtn = document.getElementById('btn-clear-image');

  if (!info) {
    empty?.classList.remove('hidden');
    list?.classList.add('hidden');
    clearBtn?.classList.add('hidden');
    return;
  }

  empty?.classList.add('hidden');
  list?.classList.remove('hidden');
  clearBtn?.classList.remove('hidden');

  _setText('info-filename',   info.filename);
  _setText('info-dimensions', `${info.width} × ${info.height} px`);
  _setText('info-format',     info.format);
  _setText('info-filesize',   formatFileSize(info.filesize));
}

// ─────────────────────────────────────────────────────────────────────────────
// Scale / calibration status
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Update the scale status indicator.
 *
 * @param {number|null} pxPerCm
 */
export function updateScaleStatus(pxPerCm) {
  const el = document.getElementById('scale-status-text');
  if (!el) return;

  if (pxPerCm === null) {
    el.textContent = t('scale.uncalibrated');
    el.className   = 'scale-uncal';
  } else {
    el.textContent = t('scale.calibrated', { value: pxPerCm.toFixed(2) });
    el.className   = 'scale-cal';
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Statistics panel
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Update the statistics panel in the right panel.
 * Pass null to show the "no analysis" placeholder.
 *
 * @param {string|null} statsText - Pre-formatted statistics text.
 */
export function updateStatsPanel(statsText) {
  const empty   = document.getElementById('stats-empty');
  const content = document.getElementById('stats-content');
  if (!empty || !content) return;

  if (!statsText) {
    empty.classList.remove('hidden');
    content.classList.add('hidden');
    content.textContent = '';
  } else {
    empty.classList.add('hidden');
    content.classList.remove('hidden');
    content.textContent = statsText;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Workflow navigation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Set which workflow step is currently active.
 *
 * @param {string} stepKey - e.g. 'import', 'rectification', 'analysis'
 */
export function setActiveStep(stepKey) {
  document.querySelectorAll('.nav-step').forEach((el) => {
    const isActive = el.dataset.step === stepKey;
    el.classList.toggle('active', isActive);
  });
}

/**
 * Enable or disable workflow step buttons.
 *
 * @param {string[]} enabled - Array of step keys to enable.
 */
export function setEnabledSteps(enabled) {
  document.querySelectorAll('.nav-step').forEach((el) => {
    el.classList.toggle('disabled', !enabled.includes(el.dataset.step));
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// State subscription (react to state changes)
// ─────────────────────────────────────────────────────────────────────────────

function _subscribeToState() {
  subscribe((state) => {
    // Update overlay checkbox states from state
    const mapping = {
      'toggle-fissures':     'fissures',
      'toggle-ridge':        'ridge',
      'toggle-side':         'side',
      'toggle-spines':       'spines',
      'toggle-ridge-spines': 'ridgeSpines',
    };
    for (const [id, key] of Object.entries(mapping)) {
      const el = document.getElementById(id);
      if (el) el.checked = state.overlays[key];
    }

    // Update scale status
    updateScaleStatus(state.pxPerCm);

    // Update image info
    updateImageInfo(state.imageInfo);
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function _setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}
