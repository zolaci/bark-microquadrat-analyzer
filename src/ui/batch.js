import { getState, getInitialAnalysisState, setState, subscribe } from '../state/AppState.js';
import { currentFiles } from './collection.js';
import { readWorkspace, parkWorkspace, releaseImage, sessionFile, outputNames } from '../io/collection.js';
import { analyzeBatchPatterns } from '../io/batch.js';
import { restricted } from '../pattern/area.js';
import { resetHistory } from '../pattern/editor.js';
import { settingsFromForm } from '../pattern/controller.js';
import { clearOverlayCache, render, workspacePng } from '../image/CanvasView.js';
import { buildCsvString, canExportCsv, csvBlob, mergeCsvTexts } from '../io/csv.js';
import { createBarkArchive } from '../io/session.js';
import { downloadBlob } from '../io/download.js';
import { showModal } from './modals.js';
import { t } from '../i18n/index.js';

const byId = id => document.getElementById(id);
const label = (key, values) => t('files.' + key, values);

export function initBatch(analyze) {
  const combined = byId('batch-combined');
  const controls = {
    fissure: 'btn-batch-fissure', pattern: 'btn-batch-pattern',
    png: 'btn-all-png', bark: 'btn-all-bark', csv: 'btn-all-csv', merged: 'btn-merged-csv',
  };
  function sync(state) {
    for (const id of ['btn-batch-fissure', 'pattern-batch', 'collection-export'])
      byId(id).hidden = !(state.fileCount > 1);
    const needsTone = !state.fissureTone || state.opencvStatus !== 'ready';
    for (const [action, id] of Object.entries(controls)) {
      const needsFissures = action === 'fissure' || (action === 'pattern' && combined.checked);
      byId(id).disabled = state.busy || state.mode === 'PATTERN' || (needsFissures && needsTone);
    }
    byId('batch-hint').hidden = !combined.checked || !!state.fissureTone;
  }
  combined.addEventListener('change', () => sync(getState()));
  subscribe(sync);
  sync(getState());
  for (const [action, id] of Object.entries(controls))
    byId(id).onclick = () => run(action, combined.checked, analyze);
}

async function classify(input, active, fissures, settings, analyze) {
  let result = input;
  if (!input.pxPerCm) throw Error(t('error.noScale'));
  if (fissures) {
    const params = { ...active.params }, fissureTone = active.fissureTone;
    const analysis = await analyze({ ...input, params, fissureTone });
    result = { ...input, params, fissureTone, analysis: { ...getInitialAnalysisState(), ...analysis },
      pattern: restricted(input.pattern?.settings.area) ? null : input.pattern,
      analysisView: 'fissure', overlays: { ...input.overlays, fissures:true, fissureBottoms:true } };
  }
  // Publish a combined result only when both passes succeeded for this picture.
  return settings ? analyzeBatchPatterns(result, settings) : result;
}

function applyResult(result, entry, visible, settings) {
  if (visible) {
    const { analysis, pattern, analysisView, overlays, patternLayers } = result;
    if (pattern !== getState().pattern) resetHistory();
    clearOverlayCache();
    setState({ analysis, pattern, analysisView, overlays, patternLayers,
      mode:null, inspectedPatch:null, hoverDepthId:null, hoverVx:null });
    render();
  } else {
    entry.saved = { ...parkWorkspace(result), patternDraft: settings || result.patternDraft };
  }
}

function run(action, combined, analyze) {
  const {entries, index, defaults} = currentFiles();
  const active = getState();
  if (entries.length < 2 || active.busy) return;
  const patterns = action === 'pattern';
  const fissures = action === 'fissure' || (patterns && combined);
  const settings = patterns && settingsFromForm(active, true);
  if (patterns && !settings) return;
  if ((fissures || patterns) && entries.some((entry, i) => {
    const state = i === index ? active : entry.saved;
    if (!state) return sessionFile(entry.file);
    return (patterns && state.pattern) || (fissures && state.analysis.fissureMask);
  }) && !confirm(label('overwrite'))) return;

  const names = outputNames(entries);
  const rows = [];
  return progressDialog(action, entries, async (entry, i, save) => {
    const visible = i === index;
    const input = visible ? active : await readWorkspace(entry, defaults);
    const name = names[i];
    try {
      if (fissures || patterns) {
        const result = await classify(input, active, fissures, settings, analyze);
        applyResult(result, entry, visible, settings);
        if (fissures && result.analysis.status && result.analysis.status !== 'ok')
          return t('v53.' + result.analysis.status);
      } else if (action === 'png') {
        save(await workspacePng(input), name + '.png');
      } else if (action === 'bark') {
        save(await createBarkArchive(input), name + '_session.bark');
      } else {
        if (!canExportCsv(input)) throw Error(t('error.noAnalysis'));
        const text = buildCsvString(input);
        if (action === 'merged') rows.push({name, text});
        else save(csvBlob(text), name + '_results.csv');
      }
    } finally {
      if (!visible) releaseImage(input);
    }
  }, save => {
    if (rows.length) save(csvBlob(mergeCsvTexts(rows).csvString), 'bark-merged.csv');
  });
}

function progressDialog(action, entries, process, finish) {
  return showModal(overlay => new Promise(resolve => {
    overlay.innerHTML = `<div class="modal" id="file-progress">
      <div class="modal-header">${label(action)}</div>
      <div class="modal-body">
        <progress max="${entries.length}" value="0"></progress>
        <p role="status"></p><div class="issues"></div>
        <div class="downloads" hidden><p>${label('retry')}</p></div>
      </div>
      <div class="modal-footer"><button class="modal-btn cancel">${label('stop')}</button></div>
    </div>`;
    const status = overlay.querySelector('[role=status]');
    const meter = overlay.querySelector('progress');
    const button = overlay.querySelector('button');
    const downloads = overlay.querySelector('.downloads');
    const issue = message => {
      const row = document.createElement('p');
      row.textContent = message;
      overlay.querySelector('.issues').append(row);
    };
    function save(blob, filename) {
      // Some mobile browsers allow just one automatic download per gesture.
      const retry = document.createElement('button');
      retry.className = 'panel-btn';
      retry.textContent = filename;
      retry.onclick = () => downloadBlob(blob, filename);
      downloads.append(retry);
      downloadBlob(blob, filename);
    }
    let stopped = false, done = 0;
    button.onclick = () => {
      stopped = true;
      button.disabled = true;
      button.textContent = t('batch.stopping');
    };
    button.focus();
    async function loop() {
      for (let i = 0; i < entries.length && !stopped; i++) {
        const entry = entries[i], name = entry.file.name;
        status.textContent = (i + 1) + ' / ' + entries.length + ' · ' + name;
        try {
          const note = await process(entry, i, save);
          if (note) issue(name + ' · ' + note);
          done++;
        } catch (error) {
          issue(name + ' · ' + error.message);
        }
        meter.value = i + 1;
        await new Promise(next => setTimeout(next, 40));
      }
      finish(save);
      status.textContent = label('completed', {done, total:entries.length});
    }
    loop().catch(error => { status.textContent = error.message; }).finally(() => {
      downloads.hidden = !downloads.querySelector('button');
      button.disabled = false;
      button.textContent = t('modal.ok');
      button.id = 'batch-done';
      button.onclick = () => resolve();
    });
  }), {explicitClose:true});
}
