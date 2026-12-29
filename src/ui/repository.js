import { showModal } from './modals.js';
import { t } from '../i18n/index.js';
import {
  treeUrl, rawUrl, supportedPaths, listing, sampleFolder, demoFolder, demoPaths,
  repositoryWidth, isPatternSample, sampleGroups, samplePlan,
} from '../io/repository.js';

// GitHub may rate-limit shared networks. Include the repository's examples in
// the deployment too. Only the selected file is downloaded.
const examples = import.meta.glob(
  [
    '/demo/*.{jpg,png}',
    '/test_images/**/*.{png,jpg,jpeg,jfif,heic,heif,avif,webp,gif,bmp,tif,tiff,bark,PNG,JPG,JPEG,HEIC,HEIF,BARK}',
    '/tests/v53/*.bark',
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

// The guided marks belong to the bundled photo, even if main changes later.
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
          <div class="repo-path"></div>
          <div class="repo-list"></div>
        </div>
        <div class="modal-footer">
          <span id="repo-width" role="status"></span>
          <label hidden><input type="checkbox" id="repo-rectified">${t('repo.rectified')}</label>
          <button class="modal-btn cancel">${t('modal.cancel')}</button>
        </div>
      </div>`;
        overlay.querySelector('.cancel').focus();
        const list = overlay.querySelector('.repo-list');
        const status = overlay.querySelector('[role=status]');
        const pathLabel = overlay.querySelector('.repo-path');
        overlay.querySelector('.cancel').onclick = () => {
          controller.abort();
          resolve(null);
        };
        let paths,
          offline = false;
        function add(label, action, dir = false) {
          const button = document.createElement('button');
          button.className = 'panel-btn';
          button.textContent = label;
          if (dir) button.classList.add('folder');
          button.onclick = action;
          list.append(button);
          return button;
        }
        function browse(folder) {
          const { files, folders } = listing(paths, folder);
          const full = (name) => (folder ? folder + '/' + name : name);
          const samples = folder === sampleFolder || folder.startsWith(sampleFolder + '/');
          const option = overlay.querySelector('#repo-rectified');
          option.closest('label').hidden = samples || folder === demoFolder || !files.some((name) => !/\.bark$/i.test(name));
          option.checked = false;
          pathLabel.textContent = 'main / ' + folder;
          list.replaceChildren();
          if (folder) add('↑ ' + t('repo.up'), () => browse(folder.split('/').slice(0, -1).join('/')), true);
          for (const name of folders) add(name + ' /', () => browse(full(name)), true);
          if (samples) {
            for (const [group, names] of sampleGroups(files, folder)) {
              const heading = document.createElement('h3');
              heading.id = 'repo-' + group;
              heading.textContent = t('repo.' + group);
              list.append(heading);
              for (const name of names) {
                const uncalibrated = group === 'rectifiedSamples' && !repositoryWidth(full(name));
                const button = add(name + (uncalibrated ? ' · ' + t('repo.needsScale') : ''), () => open(full(name), name));
                button.setAttribute('aria-describedby', heading.id);
              }
            }
          } else {
            for (const name of files) add(name, () => open(full(name), name));
          }
          const hint = folder === demoFolder ? 'repo.demoWidth' : samples ? 'repo.width' : null;
          status.textContent = !files.length && !folders.length
            ? t('repo.empty')
            : offline ? t('repo.fallback') : hint ? t(hint) : '';
          list.parentElement.scrollTop = 0;
        }
        async function open(path, name) {
          list.inert = true;
          status.textContent = t('repo.loading');
          try {
            const sample = examples['/' + path];
            let file;
            if (!offline) {
              try {
                // Fall back to the deployed copy if the raw host stalls.
                const request = sample ? AbortSignal.any([signal, AbortSignal.timeout(8000)]) : signal;
                file = await fetchFile(rawUrl(path), name, request);
              } catch (error) {
                if (!sample || signal.aborted) throw error;
              }
            }
            if (!file) file = await fetchFile(sample, name, signal);
            resolve({
              file,
              widthCm: repositoryWidth(path),
              patternSample: isPatternSample(path),
              plan: samplePlan(path),
              rectified: overlay.querySelector('#repo-rectified').checked,
            });
          } catch {
            if (!signal.aborted) status.textContent = t('repo.error');
            list.inert = false;
          }
        }
        async function load() {
          status.textContent = t('repo.loading');
          try {
            const res = await fetch(treeUrl, {
              signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
            });
            if (!res.ok) throw Error(res.status);
            const { tree, truncated } = await res.json();
            if (truncated) throw Error('Incomplete file list');
            paths = supportedPaths(tree);
          } catch {
            if (signal.aborted) return;
            offline = true;
            paths = supportedPaths(
              Object.keys(examples).map((key) => ({ type: 'blob', path: key.slice(1) })),
            );
          }
          browse(sampleFolder);
        }
        load();
      }),
  );
}
