import { documentBlock } from './reader.js';
/**
 * ui/modals.js — Modal dialog helpers
 *
 * Provides generic promise-based modal dialogs used by the application.
 * All dialogs are built programmatically to avoid template coupling.
 *
 * @module ui/modals
 */

import { APP_VERSION, CONTACT, citation } from '../../js/config/citation.js';
import { applyTranslationsToDOM, getLanguage, setLanguage, t } from '../i18n/index.js';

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
export function showModal(builder) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  document.body.appendChild(overlay);

  const opener = document.activeElement;
  // iOS can move and shrink only the visual viewport when the keyboard opens.
  const viewport = window.visualViewport;
  const fit = () => {
    if (!viewport) return;
    overlay.style.setProperty('--keyboard-height', viewport.height+'px');
    overlay.style.setProperty('--keyboard-top', viewport.offsetTop+'px');
    if (overlay.contains(document.activeElement)) {
      document.activeElement.scrollIntoView({block:'nearest'});
    }
  };
  fit();
  viewport?.addEventListener('resize', fit);
  viewport?.addEventListener('scroll', fit);
  const dismiss = () => overlay.querySelector('.cancel, .close')?.click();
  overlay.addEventListener('click', event => {
    if (event.target === overlay) dismiss();
  });
  const escape = event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    dismiss();
  };
  document.addEventListener('keydown', escape, true);
  const task = builder(overlay);
  const modal = overlay.querySelector('.modal');
  const background = [...document.querySelectorAll('#top-bar, #app-layout, #phone-nav, #phone-dock')].filter(el => !el.inert);
  for (const el of background) el.inert = true;
  modal.setAttribute('role','dialog');
  modal.setAttribute('aria-modal','true');
  modal.setAttribute('aria-label', modal.querySelector('.modal-header').textContent);
  return task.finally(() => {
    document.removeEventListener('keydown', escape, true);
    viewport?.removeEventListener('resize', fit);
    viewport?.removeEventListener('scroll', fit);
    overlay.remove();
    for (const el of background) el.inert = false;
    opener?.focus({preventScroll:true});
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
export function askImageWidthCm({ batchCount = 0, zip = false } = {}) {
  return showModal((overlay) => {
    return new Promise((resolve, reject) => {
      const modal = document.createElement('div');
      modal.className = 'modal';
      modal.innerHTML = `
        <div class="modal-header">${t(batchCount ? 'batch.mode' : 'modal.loadRectified.title')}</div>
        <div class="modal-body">
          <p class="info-placeholder">${batchCount ? t('batch.width', { n: batchCount }) : t('modal.loadRectified.prompt')}</p>
          ${zip ? `<p class="info-placeholder">${t('batch.zip')}</p>` : ''}
          <label>
            ${t('modal.loadRectified.label')}
            <input type="number" id="modal-width-input"
                   min="0.1" max="${batchCount ? 1000 : 10000}" step="any" value="${batchCount ? 10 : ''}" inputmode="decimal"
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
        if (!Number.isFinite(val) || val < Number(input.min) || val > Number(input.max)) {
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

// ─────────────────────────────────────────────────────────────────────────────
// Fissure depth measurement dialog
// Python equivalent: simpledialog.askfloat("Fissure Depth Measurement", ..., 0.1..500.0)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Ask the user for a measured fissure depth in millimetres (0.1..500.0).
 *
 * @returns {Promise<number>} Resolves with depth in mm; rejects on cancel.
 */
export function askFissureDepthMm() {
  return showModal((overlay) => {
    return new Promise((resolve, reject) => {
      const modal = document.createElement('div');
      modal.className = 'modal';
      modal.innerHTML = `
        <div class="modal-header">${t('modal.depth.title')}</div>
        <div class="modal-body">
          <p class="info-placeholder">${t('modal.depth.prompt')}</p>
          <label>
            ${t('modal.depth.label')}
            <input type="number" id="modal-depth-input"
                   min="0.1" max="500.0" step="0.1" value=""
                   autocomplete="off" />
          </label>
        </div>
        <div class="modal-footer">
          <button class="modal-btn cancel" id="modal-depth-cancel">${t('modal.cancel')}</button>
          <button class="modal-btn primary" id="modal-depth-ok">${t('modal.ok')}</button>
        </div>
      `;

      overlay.appendChild(modal);

      const input = modal.querySelector('#modal-depth-input');
      const okBtn = modal.querySelector('#modal-depth-ok');
      const cancelBtn = modal.querySelector('#modal-depth-cancel');

      requestAnimationFrame(() => input.focus());

      const submit = () => {
        const val = parseFloat(input.value);
        if (!Number.isFinite(val) || val < 0.1 || val > 500.0) {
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

// ─────────────────────────────────────────────────────────────────────────────
// Add metadata dialog
// Python equivalent: open_metadata_dialog (lines 800–866)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Open modal dialog for entering optional sample metadata.
 *
 * @param {{
 *   id: string,
 *   species: string,
 *   circumference_cm: string,
 *   dbh_cm: string,
 *   bark_thickness_mm: string,
 *   orientation: string,
 *   comment: string,
 * }} currentMetadata
 * @returns {Promise<object>} Resolves with updated metadata object; rejects on cancel.
 */
export function openMetadataDialog(currentMetadata) {
  const m = currentMetadata || {};
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

  return showModal((overlay) => {
    return new Promise((resolve, reject) => {
      const modal = document.createElement('div');
      modal.className = 'modal';
      modal.innerHTML = `
        <div class="modal-header">${t('modal.metadata.title')}</div>
        <div class="modal-body">
          <label>${t('modal.metadata.id')}
            <input type="text" id="meta-id" value="${esc(m.id)}" autocomplete="off" />
          </label>
          <label>${t('modal.metadata.species')}
            <input type="text" id="meta-species" value="${esc(m.species)}" autocomplete="off" />
          </label>
          <label>${t('modal.metadata.circumference')}
            <input type="text" id="meta-circ" value="${esc(m.circumference_cm)}" autocomplete="off" />
          </label>
          <label>${t('modal.metadata.dbh')}
            <input type="text" id="meta-dbh" value="${esc(m.dbh_cm)}" autocomplete="off" />
          </label>
          <label>${t('modal.metadata.barkThickness')}
            <input type="text" id="meta-bark" value="${esc(m.bark_thickness_mm)}" autocomplete="off" />
          </label>
          <label>${t('modal.metadata.orientation')}
            <select id="meta-orient" class="panel-select">
              <option value="">—</option>
              ${m.orientation && !['North','South'].includes(m.orientation) ? '<option selected>'+esc(m.orientation)+'</option>' : ''}
              <option value="North" ${m.orientation === 'North' ? 'selected' : ''}>${t('modal.metadata.north')}</option>
              <option value="South" ${m.orientation === 'South' ? 'selected' : ''}>${t('modal.metadata.south')}</option>
            </select>
          </label>
          <label>${t('modal.metadata.comment')}
            <input type="text" id="meta-comment" value="${esc(m.comment)}" autocomplete="off" />
          </label>
        </div>
        <div class="modal-footer">
          <button class="modal-btn cancel" id="meta-cancel">${t('modal.cancel')}</button>
          <button class="modal-btn primary" id="meta-save">${t('modal.save')}</button>
        </div>
      `;

      overlay.appendChild(modal);

      const idEl = modal.querySelector('#meta-id');
      const spEl = modal.querySelector('#meta-species');
      const circEl = modal.querySelector('#meta-circ');
      const dbhEl = modal.querySelector('#meta-dbh');
      const barkEl = modal.querySelector('#meta-bark');
      const orientEl = modal.querySelector('#meta-orient');
      const commentEl = modal.querySelector('#meta-comment');
      const saveBtn = modal.querySelector('#meta-save');
      const cancelBtn = modal.querySelector('#meta-cancel');

      requestAnimationFrame(() => idEl.focus());

      circEl.addEventListener('input', () => {
        const c = Number(circEl.value.trim().replace(',', '.'));
        dbhEl.value = Number.isFinite(c) && c > 0 ? (c / Math.PI).toFixed(2) : '';
      });

      const submit = () => {
        for (const field of [circEl,dbhEl,barkEl]) {
          const value = field.value.trim().replace(',', '.');
          if (value && (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value) || !Number.isFinite(+value))) {
            field.focus();
            field.style.borderColor = 'var(--color-status-error)';
            return;
          }
          field.value = value;
        }
        resolve({
          id: idEl.value.trim(),
          species: spEl.value.trim(),
          circumference_cm: circEl.value.trim(),
          dbh_cm: dbhEl.value.trim(),
          bark_thickness_mm: barkEl.value.trim(),
          orientation: orientEl.value,
          comment: commentEl.value.trim(),
        });
      };

      saveBtn.addEventListener('click', submit);
      cancelBtn.addEventListener('click', () => reject(new Error('User cancelled')));
      modal.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') submit();
        if (e.key === 'Escape') {
          e.preventDefault();
          reject(new Error('User cancelled'));
        }
      });
    });
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Help / User Manual & About dialogs (Python lines 753–795)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Show the User Manual modal dialog.
 *
 * @returns {Promise<void>}
 */
export const showHelpModal = () => showDocument('help');
export const showAboutModal = () => showDocument('about');

export function showDocument(name) {
  const title = {help:'modal.help.title',about:'modal.about.title',methods:'tool.methods',cite:'tool.cite'}[name];
  return showModal(overlay => new Promise(resolve => {
    overlay.innerHTML = `
      <div class="modal document">
        <div class="modal-header">${t(title)}</div>
        <div class="modal-body"></div>
        <div class="modal-footer">
          <button class="modal-btn close primary">${t('modal.close')}</button>
        </div>
      </div>`;
    const body = overlay.querySelector('.modal-body');
    const close = overlay.querySelector('.close');
    close.onclick = () => resolve();
    if (name==='about') {
      body.innerHTML = `<strong>Bark Microquadrat Analyzer · ${APP_VERSION}</strong>
        <p>${t('modal.development')}</p>
        <p>${t('modal.concept')}</p>
        <p>${t('modal.review')}</p>
        <p>${t('modal.author')}<br>${t('modal.affiliation')}</p>
        <a href="mailto:${CONTACT}">${CONTACT}</a>`;
    } else if (name==='cite') {
      const text = citation[getLanguage()];
      body.innerHTML = `<p>${t('modal.placeholder')}</p><blockquote></blockquote>`;
      const quote = body.querySelector('blockquote');
      quote.textContent=text;
      const copy=document.createElement('button');
      copy.className='modal-btn cancel-copy';
      copy.textContent=t('modal.copy');
      close.before(copy);
      copy.onclick=async()=>{
        try {
          await navigator.clipboard.writeText(text);
          copy.textContent=t('modal.copied');
        } catch {
          window.getSelection().selectAllChildren(quote);
          copy.textContent=t('modal.manualCopy');
        }
      };
    } else {
      const files = import.meta.glob('/docs/{en,hu}/{manual,methodology}.md', {
        query:'?raw', import:'default', eager:true,
      });
      const file = name === 'help' ? 'manual' : 'methodology';
      const text = files['/docs/' + getLanguage() + '/' + file + '.md'];
      const navigation = document.createElement('select');
      navigation.setAttribute('aria-label', t('modal.contents'));
      navigation.add(new Option(t('modal.contents'), ''));
      const headings = [];
      for (const paragraph of text.trim().split(/\n\s*\n/)) {
        const heading = paragraph.startsWith('## ');
        const part = documentBlock(paragraph);
        if (heading) {
          navigation.add(new Option(part.textContent, String(headings.length)));
          headings.push(part);
        }
        body.append(part);
      }
      navigation.onchange = () => {
        if (navigation.value === '') body.scrollTop = 0;
        else headings[navigation.value].scrollIntoView({block:'start'});
      };
      body.tabIndex = 0;
      body.parentElement.classList.add('reader');
      body.before(navigation);
    }
    close.focus();
  }));
}

// ─────────────────────────────────────────────────────────────────────────────
// Reference scale 2-point calibration distance dialog
// Python equivalent: simpledialog.askfloat("Scale Calibration", ..., initialvalue=float(num_intervals), minvalue=0.1)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Ask the user for the physical distance in centimetres between two selected graduation marks.
 *
 * @param {number} numIntervals
 * @returns {Promise<number>} Resolves with distance >= 0.1 cm; rejects on cancel.
 */
export function askCalibrationDistanceCm(numIntervals) {
  return showModal((overlay) => {
    return new Promise((resolve, reject) => {
      const modal = document.createElement('div');
      modal.className = 'modal';
      modal.innerHTML = `
        <div class="modal-header">${t('modal.calib.title')}</div>
        <div class="modal-body">
          <p class="info-placeholder">${t('modal.calib.prompt', { intervals: numIntervals })}</p>
          <label>
            ${t('modal.calib.label')}
            <input type="number" id="modal-calib-input"
                   min="0.1" max="10000" step="0.1" value="1"
                   autocomplete="off" />
          </label>
        </div>
        <div class="modal-footer">
          <button class="modal-btn cancel" id="modal-calib-cancel">${t('modal.cancel')}</button>
          <button class="modal-btn primary" id="modal-calib-ok">${t('modal.ok')}</button>
        </div>
      `;

      overlay.appendChild(modal);

      const input = modal.querySelector('#modal-calib-input');
      const okBtn = modal.querySelector('#modal-calib-ok');
      const cancelBtn = modal.querySelector('#modal-calib-cancel');

      requestAnimationFrame(() => {
        input.focus();
        input.select();
      });

      const submit = () => {
        const val = parseFloat(input.value);
        if (!Number.isFinite(val) || val < 0.1 || val > 10000) {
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


// Agreement is per visit. There are no consent cookies or persistent identifiers.
export function welcome() {
  return showModal(overlay => new Promise(resolve => {
    overlay.innerHTML = `<div class="modal welcome" aria-labelledby="welcome-title">
      <div class="modal-header"><span id="welcome-title">Bark Microquadrat Analyzer · ${APP_VERSION}</span>
        <button id="welcome-language" class="lang-btn" type="button"></button>
      </div>
      <div class="modal-body">
        <p data-i18n="intro.privacy"></p><p data-i18n="intro.cite"></p>
        <blockquote></blockquote>
      </div>
      <button id="welcome-demo" class="intro-demo"><span aria-hidden="true">▶</span> <span data-i18n="intro.demo"></span></button>
      <div class="modal-footer">
        <button id="welcome-cancel" class="modal-btn" data-i18n="modal.cancel"></button>
        <button id="welcome-agree" class="modal-btn primary" data-i18n="intro.agree"></button>
      </div></div>`;
    const language = overlay.querySelector('#welcome-language');
    function localize() {
      const lang = getLanguage();
      language.lang = lang === 'hu' ? 'en' : 'hu';
      language.textContent = lang === 'hu' ? 'English' : 'Magyar';
      overlay.querySelector('blockquote').textContent = citation[lang];
    }
    language.onclick = () => {
      setLanguage(language.lang);
      localize();
    };
    applyTranslationsToDOM(overlay);
    localize();
    overlay.querySelector('#welcome-cancel').onclick=()=>{
      if (history.length > 1) history.back();
      else location.replace('about:blank');
    };
    const agree=overlay.querySelector('#welcome-agree');
    overlay.querySelector('#welcome-demo').onclick = () => resolve('demo');
    agree.onclick = () => resolve('workspace');
    agree.focus();
  }));
}

/** Side names refer to the displayed photo, regardless of tracing direction. */
export function askSingleScaleSide(sides) {
  return showModal(overlay => new Promise(resolve => {
    overlay.innerHTML = `
      <div class="modal single-scale">
        <div class="modal-header">${t('rect.singleTitle')}</div>
        <div class="modal-body">
          <strong>${t('rect.singleWarning')}</strong>
          <p>${t('rect.singleChoose')}</p>
        </div>
        <div class="modal-footer"><button class="modal-btn cancel">${t('modal.cancel')}</button></div>
      </div>`;
    const body = overlay.querySelector('.modal-body');
    for (const [side,depth] of Object.entries(sides)) {
      const button = document.createElement('button');
      button.className = 'panel-btn';
      button.id = 'single-' + side;
      button.textContent = t('rect.'+side);
      button.disabled = depth < 2;
      button.onclick = () => resolve(side);
      body.append(button);
    }
    overlay.querySelector('.cancel').onclick = () => resolve(null);
    body.querySelector('button:enabled').focus();
  }));
}
