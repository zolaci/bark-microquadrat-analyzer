import { t, setLanguage, onLanguageChange } from '../i18n/index.js';
import { getState, subscribe } from '../state/AppState.js';
import { CONTACT } from '../../js/config/citation.js';
import { showDocument } from './modals.js';

const glass = '<circle cx="10" cy="10" r="6.8"/><path d="M15 15l6 6M7 10h6"/>';
const ring = '<circle cx="12" cy="12" r="9.3"/>';
const icons = {
  zoomIn: glass + '<path d="M10 7v6"/>',
  zoomOut: glass,
  inspect:
    '<path stroke-dasharray="3 3" d="M4 8Q3 2 10 3L17 5Q23 6 20 12L19 17Q18 23 12 20L5 19Q1 17 4 8Z"/>',
  demo: '<rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="M10 8l6 4-6 4z"/>',
  help: ring + '<path d="M9 9a3 3 0 1 1 4.5 2.6Q12 12 12 14M12 17v.1"/>',
  methods: '<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
  email: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 7 9 7 9-7"/>',
  about: ring + '<path d="M12 7v.2M10.5 11H12v6M10 17h4"/>',
  cite: '<path d="M3 6h7v7q0 5-6 6l3-6H3ZM14 6h7v7q0 5-6 6l3-6h-4Z"/>',
};

export function toolState({ image, analysis, mode }) {
  return {
    zoomIn: { enabled: !!image },
    demo: { enabled: false },
    zoomOut: { enabled: !!image },
    inspect: { enabled: !!(image && analysis.fissureMask), active: mode === 'INSPECT' },
  };
}

export function initTopBar(callbacks) {
  const tools = document.getElementById('tools');
  const controls = {};
  // Closing a dialog can fire pointerenter on its opener without any motion.
  // Show its tooltip again only after a real return or keyboard navigation.
  let previousTool = null;
  document.addEventListener('pointermove', (event) => {
    const tool = event.target.closest?.('#tools span');
    if (tool && tool !== previousTool) tool.classList.remove('dismissed');
    previousTool = tool;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Tab' && !document.querySelector('.modal-overlay'))
      tools.querySelectorAll('.dismissed').forEach((el) => el.classList.remove('dismissed'));
  });
  for (const [name, svg] of Object.entries(icons)) {
    const wrap = document.createElement('span');
    const el = document.createElement(name === 'email' ? 'a' : 'button');
    el.id = 'tool-' + name;
    el.innerHTML =
      '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      svg +
      '</svg>';
    if (name === 'email') el.href = 'mailto:' + CONTACT;
    else if (name !== 'demo') el.onclick = callbacks[name] ?? (() => showDocument(name));
    el.addEventListener('click', () => {
      previousTool = wrap;
      wrap.classList.add('dismissed');
    });
    wrap.append(el);
    tools.append(wrap);
    controls[name] = el;
  }
  const languages = document.querySelectorAll('.lang-btn');
  languages.forEach((btn) => (btn.onclick = () => setLanguage(btn.dataset.lang)));
  onLanguageChange((lang) => {
    document.documentElement.lang = lang;
    languages.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lang === lang);
      btn.setAttribute('aria-pressed', String(btn.dataset.lang === lang));
    });
    for (const [name, el] of Object.entries(controls)) {
      const label = t('tool.' + name);
      el.parentElement.dataset.tip = label;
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
