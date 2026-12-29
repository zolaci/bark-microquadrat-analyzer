import { getLanguage, onLanguageChange, t } from '../i18n/index.js';
import { controlNotes } from '../i18n/controlHelp.js';
import { getState } from '../state/AppState.js';
import '../styles/controlHelp.css';

// Resolve a visible label, slider value, icon or disabled toolbar wrapper
// to the same underlying control. Review controls are replaced on each edit.
function controlAt(target) {
  const item = target?.closest?.('button, input, select, summary, a, label, .param-value, .slider-track, .pan-track, #tools span');
  if (item?.matches('label')) return item.control;
  if (item?.matches('.param-value')) return item.parentElement.querySelector('label')?.control;
  if (item?.matches('.slider-track, #tools span')) return item.firstElementChild;
  return item;
}

const aliases = {
  'drop-zone-inner': 'btn-load-raw-panel',
  'touch-calibrate': 'btn-rect-calibrate',
  'btn-pattern-metadata': 'btn-metadata',
  'pattern-new-kind': 'pattern-kind',
};
const helpKeys = {
  'pattern-sensitivity': 'pattern.sensitivityHelp',
  'pattern-axisDeg': 'pattern.axisDegHelp',
  'pattern-marginMm': 'pattern.marginMmHelp',
  'pattern-useExamples': 'pattern.useExamplesHelp',
};

function keyFor(el) {
  if (el.classList.contains('section-header')) return el.closest('section').dataset.section;
  if (el.dataset.lang) return 'lang-' + el.dataset.lang;
  if (el.dataset.page) return 'phone-' + el.dataset.page;
  if (el.matches('summary')) return el.parentElement.id || 'pattern-edit';
  if (el.id === 'btn-run-analysis' && getState().batch)
    return getState().batch.phase === 'running' ? 'batch-stop' : 'batch-run';
  if (el.matches('.repo-list button')) {
    if (el.classList.contains('folder')) return 'repo-folder';
    return /\.bark$/i.test(el.textContent) ? 'btn-load-session-panel' : 'repo-photo';
  }
  if (el.matches('.depth-context-menu button')) return 'touch-delete';
  if (el.matches('.modal .close')) return 'close';
  if (el.matches('.modal .cancel-copy')) return 'copy';
  if (el.matches('.modal .cancel')) return 'cancel';
  if (el.matches('.document select')) return 'contents';
  if (el.matches('a[href^="mailto:"]')) return 'email';
  if (el.id.startsWith('modal-') && el.id.endsWith('-ok')) return 'confirm';
  return aliases[el.id] || el.id;
}

const note = key => controlNotes[key]?.[getLanguage() === 'hu' ? 1 : 0];
function description(el) {
  if (el.dataset.demo) {
    return t({ analysis: 'demo.analysisSummary', pattern: 'demo.patternSummary', rectification: 'demo.rectSummary' }[el.dataset.demo]);
  }
  const key = keyFor(el);
  return helpKeys[key] ? t(helpKeys[key]) : note(key);
}

function placeTip(tip, el) {
  const box = el.getBoundingClientRect();
  const viewport = window.visualViewport;
  const left = viewport?.offsetLeft || 0, top = viewport?.offsetTop || 0;
  const right = left + (viewport?.width || innerWidth), bottom = top + (viewport?.height || innerHeight);
  const x = (box.left + box.right - tip.offsetWidth) / 2;
  const y = box.bottom + tip.offsetHeight + 8 <= bottom ? box.bottom + 6 : box.top - tip.offsetHeight - 6;
  tip.style.left = Math.max(left + 6, Math.min(x, right - tip.offsetWidth - 6)) + 'px';
  tip.style.top = Math.max(top + 6, Math.min(y, bottom - tip.offsetHeight - 6)) + 'px';
}

export function initControlHelp() {
  const tip = document.createElement('div');
  tip.id = 'control-help';
  tip.setAttribute('role', 'tooltip');
  const hint = document.createElement('p');
  hint.className = 'control-help-hint';
  document.querySelector('#pattern-options summary').after(hint);
  let owner, timer, lastHover, press, held, keyboard;
  function hide() {
    clearTimeout(timer);
    press = null;
    if (!owner) return;
    const ids = owner.getAttribute('aria-describedby')?.split(/\s+/).filter(id => id !== tip.id);
    if (ids?.length) owner.setAttribute('aria-describedby', ids.join(' '));
    else owner.removeAttribute('aria-describedby');
    owner = null;
    tip.remove();
  }
  function show(el) {
    if (!el?.isConnected || !el.getClientRects().length || el.closest('[inert]')) return false;
    const text = description(el);
    if (!text) return false;
    owner = el;
    tip.textContent = text;
    if (el.id.startsWith('tool-')) {
      const title = document.createElement('strong');
      title.textContent = el.getAttribute('aria-label');
      tip.prepend(title);
    }
    // A native dialog sits in the browser's top layer, above the body.
    (el.closest('dialog[open]') || document.body).append(tip);
    const previous = el.getAttribute('aria-describedby');
    el.setAttribute('aria-describedby', previous ? previous + ' ' + tip.id : tip.id);
    placeTip(tip, el);
    return true;
  }
  const menuHint = hint.cloneNode();
  onLanguageChange(() => {
    hide();
    hint.textContent = menuHint.textContent = note('touch-help');
  });
  document.addEventListener('toggle', e => {
    if (e.target.id === 'phone-more' && e.target.open)
      e.target.querySelector('div').append(menuHint);
  }, true);

  // Require real pointer movement. Closing a dialog can fire a synthetic
  // pointerenter over the opener even when the mouse hasn't moved.
  document.addEventListener('pointermove', e => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) hide();
    if (e.pointerType === 'touch' || e.buttons) return;
    const el = controlAt(e.target);
    if (el === lastHover) return;
    lastHover = el;
    hide();
    if (el) timer = setTimeout(() => {
      if (controlAt(document.elementFromPoint(e.clientX, e.clientY)) === el) show(el);
    }, 400);
  });
  document.addEventListener('pointerout', e => {
    if (e.pointerType !== 'touch' && !e.relatedTarget) {
      lastHover = null;
      hide();
    }
  });
  document.addEventListener('keydown', e => {
    held = null;
    keyboard = e.key === 'Tab';
    if (e.key === 'Escape' && owner) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    hide();
  }, true);
  document.addEventListener('focusin', e => {
    if (!keyboard) return;
    hide();
    show(controlAt(e.target));
  });
  // A touch release can transfer focus from a different button before the
  // synthetic click. Keep the requested note visible during this transfer.
  document.addEventListener('focusout', e => {
    if (e.target === owner && !held) hide();
  });

  // A stationary hold asks for help. Finger movement, scrolling or a
  // second contact cancels it. Slider thumbs retain hold-and-drag.
  document.addEventListener('pointerdown', e => {
    hide();
    held = null;
    keyboard = false;
    lastHover = null;
    if (!e.isPrimary || e.pointerType !== 'touch' ||
        !e.target.closest('button, label, summary, input[type=checkbox]') ||
        e.target.matches('select, input:not([type=checkbox])')) return;
    const el = controlAt(e.target);
    press = { x: e.clientX, y: e.clientY };
    timer = setTimeout(() => {
      if (!show(el)) return;
      held = el;
      timer = setTimeout(hide, 7000);
    }, 550);
  }, true);
  document.addEventListener('pointerup', () => {
    if (press && !held) hide();
    press = null;
  }, true);
  document.addEventListener('pointercancel', hide, true);
  document.addEventListener('contextmenu', e => {
    if ((press || held) && e.pointerType !== 'mouse') e.preventDefault();
  }, true);
  document.addEventListener('click', e => {
    if (held && held === controlAt(e.target)) {
      held = null;
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    hide();
  }, true);
  document.addEventListener('scroll', () => {
    if (owner && keyboard && document.activeElement === owner) placeTip(tip, owner);
    else if (owner || press) hide();
  }, true);
  window.addEventListener('blur', hide);
  window.addEventListener('resize', hide);
}
