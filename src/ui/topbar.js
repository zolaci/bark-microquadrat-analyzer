import { t, setLanguage, onLanguageChange } from '../i18n/index.js';
import { getState, subscribe } from '../state/AppState.js';
import { bugReport } from './report.js';
import { showDocument } from './modals.js';

const glass = '<circle cx="10" cy="10" r="6.8"/><path d="M15 15l6 6M7 10h6"/>';
const ring = '<circle cx="12" cy="12" r="9.3"/>';
const icons = {
  zoomIn: glass + '<path d="M10 7v6"/>',
  zoomOut: glass,
  inspect:
    '<path stroke-dasharray="3 3" d="M4 8Q3 2 10 3L17 5Q23 6 20 12L19 17Q18 23 12 20L5 19Q1 17 4 8Z"/>',
  pointer: '<path d="m3 2 17 10-7 1.5 4 7-3.5 2-4-7L5 21Z" fill="currentColor" fill-opacity=".26"/>',
  demo: '<rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="M10 8l6 4-6 4z"/>',
  help: ring + '<path d="M9 9a3 3 0 1 1 4.5 2.6Q12 12 12 14M12 17v.1"/>',
  methods: '<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
  bug: '<rect x="6" y="7" width="12" height="14" rx="6"/><path d="M9 7a3 3 0 0 1 6 0M9 5 7 3m8 2 2-2M6 11 3 8m3 6H2m4 3-3 3m15-9 3-3m-3 6h4m-4 3 3 3m-9-7v8"/>',
  about: ring + '<path d="M12 7v.2M10.5 11H12v6M10 17h4"/>',
  cite: '<path d="M3 6h7v7q0 5-6 6l3-6H3ZM14 6h7v7q0 5-6 6l3-6h-4Z"/>',
};

export function toolState({ image, analysis, mode, patternEdit, patternInspector, pattern }) {
  return {
    zoomIn: { enabled: !!image },
    demo: { enabled: true },
    zoomOut: { enabled: !!image },
    inspect: mode === 'PATTERN'
      ? { enabled: patternEdit?.tool === 'review', active: !!patternInspector && patternEdit?.tool === 'review' }
      : { enabled: !!(image && (analysis.fissureMask || pattern)), active: mode === 'INSPECT' },
  };
}

export function initTopBar(callbacks) {
  const tools = document.getElementById('tools');
  const controls = {};
  const note = document.createElement('div');
  note.className = 'toolbar-caption';
  note.setAttribute('role', 'tooltip');
  const hide = () => note.remove();
  function show(button) {
    note.textContent = button.getAttribute('aria-label');
    document.body.append(note);
    const box = button.getBoundingClientRect();
    const left = Math.min(innerWidth - note.offsetWidth - 6, box.left + (box.width - note.offsetWidth)/2);
    note.style.left = Math.max(6, left) + 'px';
    note.style.top = (box.bottom + 7) + 'px';
  }
  window.addEventListener('resize', hide);
  window.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
  document.addEventListener('pointerdown', hide, true);
  for (const [name, svg] of Object.entries(icons)) {
    const wrap = document.createElement('span');
    const el = document.createElement('button');
    el.id = 'tool-' + name;
    if (name === 'pointer') {
      wrap.className = 'mobile-pointer';
      el.setAttribute('aria-pressed', 'false');
    }
    el.innerHTML =
      '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      svg +
      '</svg>';
    if (name === 'bug') el.onclick = bugReport;
    else el.onclick = callbacks[name] ?? (() => showDocument(name));
    wrap.onpointerenter = e => { if (e.pointerType === 'mouse') show(el); };
    wrap.onpointerleave = hide;
    el.onfocus = () => { if (el.matches(':focus-visible')) show(el); };
    el.onblur = hide;
    el.addEventListener('click', hide, true);
    wrap.append(el);
    tools.append(wrap);
    controls[name] = el;
  }
  const languages = document.querySelectorAll('.lang-btn');
  languages.forEach((btn) => (btn.onclick = () => setLanguage(btn.dataset.lang)));
  onLanguageChange((lang) => {
    hide();
    document.documentElement.lang = lang;
    languages.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lang === lang);
      btn.setAttribute('aria-pressed', String(btn.dataset.lang === lang));
    });
    for (const [name, el] of Object.entries(controls)) {
      const label = t('tool.' + name);
      el.setAttribute('aria-label', label);
    }
    for (const id of ['pan-x', 'pan-y', 'tools', 'lang-selector', 'left-panel', 'right-panel'])
      document.getElementById(id).setAttribute('aria-label', t('label.' + id));
  });
  function sync(state) {
    for (const [name, { enabled, active }] of Object.entries(toolState(state))) {
      controls[name].disabled = !enabled;
      if (active !== undefined) controls[name].setAttribute('aria-pressed', String(active));
    }
  }
  subscribe(sync);
  sync(getState());
}
