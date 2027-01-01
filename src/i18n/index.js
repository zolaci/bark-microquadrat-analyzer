/**
 * i18n/index.js — Translation engine
 *
 * Usage:
 *   import { t, setLanguage, getLanguage, onLanguageChange } from './i18n/index.js';
 *
 *   t('btn.loadRaw')                   → "Load image(s)..." (or Hungarian equivalent)
 *   t('toast.imageLoaded', { filename: 'bark.png' }) → "Image loaded: bark.png"
 *
 * Design decisions:
 *  - Two languages only (en / hu). Adding more requires only a new translation file.
 *  - Falls back to English when a key is missing in the active language.
 *  - Falls back to the raw key when missing in both languages (never crashes).
 *  - Supports simple {placeholder} interpolation.
 *  - Listeners can subscribe to language changes (for dynamic UI updates).
 */

import en from './en.js';
import hu from './hu.js';

/** @type {Record<string, Record<string, string>>} */
const LOCALES = { en, hu };

/** Currently active locale code. */
let _currentLang = 'en';

// Chrome can report a different UI locale and website preference list.
// Some privacy settings also shorten the list to a single language.
export function browserLanguage(browser, locale = Intl.DateTimeFormat().resolvedOptions().locale) {
  const hints = [browser.language, ...(browser.languages ?? []), locale];
  return hints.some(tag => /^hu(?:[-_]|$)/i.test(tag?.trim())) ? 'hu' : 'en';
}

/** Change listeners. */
const _listeners = new Set();

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Translate a key with optional interpolation.
 *
 * @param {string} key
 * @param {Record<string, string | number>} [vars] - Values to interpolate.
 * @returns {string}
 */
export function t(key, vars) {
  const locale = LOCALES[_currentLang] ?? {};
  const fallback = LOCALES['en'] ?? {};

  let str = locale[key] ?? fallback[key] ?? key;

  if (vars) {
    str = str.replace(/\{(\w+)\}/g, (_, name) =>
      vars[name] !== undefined ? String(vars[name]) : `{${name}}`
    );
  }

  return str;
}

/**
 * Change the active language and notify all listeners.
 *
 * @param {'en' | 'hu'} lang
 */
export function setLanguage(lang) {
  if (!(lang in LOCALES)) {
    console.warn(`[i18n] Unknown locale: "${lang}". Falling back to "en".`);
    lang = 'en';
  }
  if (_currentLang === lang) return;

  _currentLang = lang;
  _notifyListeners();
}

/**
 * Returns the currently active language code.
 * @returns {string}
 */
export function getLanguage() {
  return _currentLang;
}

/**
 * Returns all available locale codes.
 * @returns {string[]}
 */
export function getAvailableLanguages() {
  return Object.keys(LOCALES);
}

/**
 * Subscribe to language changes.
 * The callback is invoked immediately with the current language and
 * whenever the language is subsequently changed.
 *
 * @param {(lang: string) => void} callback
 * @returns {() => void} Unsubscribe function
 */
export function onLanguageChange(callback) {
  _listeners.add(callback);
  callback(_currentLang); // immediate call
  return () => _listeners.delete(callback);
}

// ─────────────────────────────────────────────────────────────────────────────
// DOM helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Update all DOM elements that carry a `data-i18n` attribute.
 * Called automatically on language change and once on initial load.
 */
export function applyTranslationsToDOM(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });

  // Also update `title` attributes
  root.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title');
    if (key) el.setAttribute('title', t(key));
  });

  // Update `placeholder` attributes
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.setAttribute('placeholder', t(key));
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Internal
// ─────────────────────────────────────────────────────────────────────────────

function _notifyListeners() {
  for (const cb of _listeners) {
    try { cb(_currentLang); } catch (e) { console.error('[i18n]', e); }
  }
}
