import { showModal } from './modals.js';
import { t } from '../i18n/index.js';
import {
  sampleLabel, sampleFolder, demoPaths,
  repositoryWidth, isPatternSample, sampleGroups, samplePlan,
} from '../io/repository.js';

// The build supplies a fixed set of asset URLs. Fetch only the chosen file.
const examples = import.meta.glob(
  [
    '/demo/*.{jpg,png}',
    '/test_images/*.{png,jpg,jpeg,jfif,heic,heif,avif,webp,gif,bmp,tif,tiff,bark,PNG,JPG,JPEG,JFIF,HEIC,HEIF,AVIF,WEBP,GIF,BMP,TIF,TIFF,BARK}',
  ],
  {
    query: '?url',
    import: 'default',
    eager: true,
  },
);

async function fetchFile(url, name, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw Error(response.status);
  const data = await response.blob();
  if (!data.size || data.type.startsWith('text/html')) throw Error('Invalid file');
  return new File([data], name);
}

const prefix = '/' + sampleFolder + '/';
const samples = sampleGroups(Object.keys(examples)
  .filter(key => key.startsWith(prefix)).map(key => key.slice(prefix.length)).sort());

// Guided marks belong to the bundled demonstration photograph.
export async function demoSample(kind) {
  const path = demoPaths[kind];
  const url = examples['/' + path];
  if (!url) throw Error(path);
  const name = path.split('/').pop();
  return { file: await fetchFile(url, name), widthCm: repositoryWidth(path) };
}

export function chooseRepositoryFile() {
  return showModal(
    (overlay) =>
      new Promise((resolve) => {
        const controller = new AbortController();
        const { signal } = controller;
        overlay.innerHTML = `
      <div class="modal document repository">
        <div class="modal-header">${t('repo.open')}</div>
        <div class="modal-body">
          <div class="repo-list"></div>
        </div>
        <div class="modal-footer">
          <button id="repo-select" class="modal-btn">${t('files.choose')}</button>
          <button id="repo-load" class="modal-btn primary" hidden></button>
          <span id="repo-status" role="status"></span>
          <button class="modal-btn cancel">${t('modal.cancel')}</button>
        </div>
      </div>`;
        overlay.querySelector('.cancel').focus();
        const list = overlay.querySelector('.repo-list');
        const status = overlay.querySelector('[role=status]');
        overlay.querySelector('.cancel').onclick = () => {
          controller.abort();
          resolve(null);
        };
        const choose = overlay.querySelector('#repo-select');
        const submit = overlay.querySelector('#repo-load');
        const selected = new Set();
        function update() {
          submit.textContent = t('files.open', { n: selected.size });
          submit.disabled = !selected.size;
        }
        choose.onclick = () => {
          const multiple = submit.hidden;
          submit.hidden = !multiple;
          choose.textContent = t(multiple ? 'files.single' : 'files.choose');
          selected.clear();
          status.textContent = '';
          for (const button of list.querySelectorAll('button')) {
            if (multiple) button.setAttribute('aria-pressed', 'false');
            else button.removeAttribute('aria-pressed');
          }
          update();
        };
        submit.onclick = () => open([...selected]);
        if (!samples.length) status.textContent = t('repo.empty');
        for (const [group, names] of samples) {
          const heading = document.createElement('h3');
          heading.id = 'repo-' + group;
          heading.textContent = t('repo.' + group);
          list.append(heading);
          for (const name of names) {
            const button = document.createElement('button');
            button.className = 'panel-btn';
            button.textContent = sampleLabel(name);
            button.setAttribute('aria-describedby', heading.id);
            button.onclick = () => {
              if (submit.hidden) return open([name]);
              if (selected.has(name)) selected.delete(name);
              else selected.add(name);
              button.setAttribute('aria-pressed', String(selected.has(name)));
              update();
            };
            list.append(button);
          }
        }
        async function open(names) {
          submit.disabled = choose.disabled = true;
          list.inert = true;
          status.textContent = t('repo.loading');
          try {
            const files = [];
            for (const name of names) {
              const path = sampleFolder + '/' + name;
              const file = await fetchFile(examples['/' + path], name, signal);
              files.push({file, widthCm: repositoryWidth(path), patternSample: isPatternSample(path),
                plan: samplePlan(path), sample: true});
            }
            resolve(files);
          } catch {
            if (!signal.aborted) status.textContent = t('repo.error');
            list.inert = false;
            choose.disabled = submit.disabled = false;
          }
        }
      }),
  );
}
