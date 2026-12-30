import { citationFiles, citationStyles, APP_VERSION } from '../../js/config/citation.js';
import { t } from '../i18n/index.js';
import { downloadBlob } from '../io/download.js';

export function renderCitations(body) {
  body.classList.add('citations');
  const exports = document.createElement('div');
  exports.className = 'citation-exports';
  const label = document.createElement('strong');
  label.textContent = t('modal.exportCitation');
  exports.append(label);
  for (const [format, extension, mime, lines] of citationFiles) {
    const button = document.createElement('button');
    button.textContent = format;
    button.onclick = () => {
      const file = new Blob([lines.join('\r\n') + '\r\n'], {type: mime + ';charset=utf-8'});
      downloadBlob(file, 'Bark-Microquadrat-Analyzer-' + APP_VERSION + '.' + extension);
    };
    exports.append(button);
  }
  body.append(exports);
  for (const [style, text] of citationStyles) {
    const entry = document.createElement('section');
    const heading = document.createElement('h3');
    heading.textContent = style;
    const quote = document.createElement('p');
    quote.textContent = text;
    const copy = document.createElement('button');
    copy.className = 'modal-btn cancel-copy';
    copy.textContent = t('modal.copy');
    copy.setAttribute('aria-label', t('modal.copy') + ' · ' + style);
    copy.setAttribute('aria-live', 'polite');
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(text);
        copy.textContent = t('modal.copied');
      } catch {
        window.getSelection().selectAllChildren(quote);
        copy.textContent = t('modal.manualCopy');
      }
    };
    entry.append(heading,copy,quote);
    body.append(entry);
  }
}
