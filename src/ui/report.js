import { CONTACT } from '../../js/config/citation.js';
import { notify } from './toast.js';
import { t } from '../i18n/index.js';
import { reportMailto } from '../io/report.js';
import { saveBarkSession } from '../io/session.js';
import { getState } from '../state/AppState.js';
import { showModal } from './modals.js';

export function bugReport() {
  const state = getState();
  if (state.imageData) {
    showModal(overlay => new Promise(resolve => {
      overlay.innerHTML = `<div class="modal report">
        <div class="modal-header">${t('tool.bug')}</div>
        <div class="modal-body">
          <p>${t('report.attach')}</p>
          <strong>${CONTACT}</strong>
          <p class="report-warning">${t('report.warning')}</p>
          <p role="status"></p>
        </div>
        <div class="modal-footer">
          <button class="modal-btn close">${t('modal.close')}</button>
          <button id="report-file" class="modal-btn primary">${t('report.file')}</button>
        </div></div>`;
      const download = overlay.querySelector('#report-file');
      const status = overlay.querySelector('[role=status]');
      overlay.querySelector('.close').onclick = () => resolve();
      download.focus();
      download.onclick = async () => {
        download.disabled = true;
        status.textContent = t('report.packing');
        try {
          const filename = await saveBarkSession(state);
          status.textContent = t('report.saved', { filename });
        } catch {
          status.textContent = t('error.save');
          download.disabled = false;
        }
      };
    }));
  } else notify.info(t('tool.bug') + ' · ' + CONTACT, 7000);
  // A blocked or unconfigured mail handler must not navigate away from unsaved work.
  const mailto = reportMailto(t('tool.bug'), t(state.imageData ? 'report.promptSession' : 'report.prompt'));
  window.open(mailto, '_blank', 'noopener,noreferrer');
}
