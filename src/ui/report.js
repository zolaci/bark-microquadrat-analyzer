import { CONTACT } from '../../js/config/citation.js';
import { t } from '../i18n/index.js';
import { emailDraft, subject } from '../io/report.js';
import { createBarkArchive } from '../io/session.js';
import { getState } from '../state/AppState.js';
import { showModal } from './modals.js';

export function bugReport() {
  const state = getState();
  const attached = !!state.imageData;
  return showModal(
    (overlay) =>
      new Promise((resolve) => {
        overlay.innerHTML = `<div class="modal report">
      <div class="modal-header">${t('tool.bug')}</div>
      <div class="modal-body">
        <p>${t('report.recipient')} <strong>${CONTACT}</strong></p>
        <p class="report-warning">${t(attached ? 'report.warning' : 'report.empty')}</p>
        <label>${t('report.details')}<textarea rows="4" maxlength="4000"></textarea></label>
        <p role="status"></p>
        <div class="report-options" hidden>
          <a id="report-eml" download="bark-report.eml">${t('report.eml')}</a>
          <p>${t('report.open')}</p>
          <button id="report-share" class="modal-btn primary" hidden>${t('report.share')}</button>
          <p>${t('report.manual')}</p>
          <a id="report-file" download="session.bark">${t('report.file')}</a>
          <a id="report-mail">${t('report.mail')}</a>
        </div>
      </div>
      <div class="modal-footer">
        <button class="modal-btn cancel">${t('modal.cancel')}</button>
        <button id="report-prepare" class="modal-btn primary">${t(attached ? 'report.prepare' : 'report.mail')}</button>
      </div></div>`;
        const el = (selector) => overlay.querySelector(selector);
        const urls = [];
        const link = (blob) => {
          const url = URL.createObjectURL(blob);
          urls.push(url);
          return url;
        };
        const prepare = el('#report-prepare'),
          status = el('[role=status]'),
          input = el('textarea');
        el('.cancel').onclick = () => {
          urls.forEach((url) => URL.revokeObjectURL(url));
          resolve();
        };
        input.focus();
        prepare.onclick = async () => {
          const message = input.value.trim() || subject;
          const mail =
            'mailto:' +
            CONTACT +
            '?subject=' +
            encodeURIComponent(subject) +
            '&body=' +
            encodeURIComponent(message);
          if (!attached) {
            location.href = mail;
            return;
          }
          prepare.disabled = true;
          input.readOnly = true;
          status.textContent = t('report.packing');
          try {
            const archive = await createBarkArchive(state);
            const draft = await emailDraft(message, archive);
            if (!overlay.isConnected) return;
            el('#report-file').href = link(archive);
            el('#report-eml').href = link(draft);
            el('#report-mail').href = mail;
            const share = el('#report-share');
            const files = [new File([archive], 'session.bark', { type: 'application/octet-stream' })];
            if (navigator.share && navigator.canShare?.({ files })) {
              share.hidden = false;
              share.onclick = async () => {
                try {
                  await navigator.share({ files, title: subject, text: message });
                } catch (error) {
                  if (error.name !== 'AbortError') status.textContent = t('report.manual');
                }
              };
            }
            prepare.hidden = true;
            el('.cancel').textContent = t('modal.close');
            status.textContent = '';
            el('.report-options').hidden = false;
            el('#report-eml').focus();
          } catch {
            input.readOnly = false;
            prepare.disabled = false;
            status.textContent = t('error.save');
          }
        };
      }),
  );
}
