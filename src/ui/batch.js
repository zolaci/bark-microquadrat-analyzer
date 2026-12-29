import { downloadBlob } from '../io/download.js';
import {imageAccept} from '../image/formats.js';
import { Batch, inventory, outputSink, stem } from '../io/batch.js';
import { getState, setState } from '../state/AppState.js';
import { t } from '../i18n/index.js';
import { setPanelExpanded } from './panels.js';
import { askImageWidthCm } from './modals.js';
import { settingsFromForm } from '../pattern/controller.js';

let batch;
const button = () => document.getElementById('btn-run-analysis');

export function leaveBatch() {
  if (!batch) return true;
  if (batch.phase === 'running') return false;
  const message = batch.sink.hasOutput ? 'batch.leaveZip' : 'batch.leave';
  if (batch.phase === 'paused' && !confirm(t(message, batch.progress))) return false;
  batch = null;
  setState({batch:null});
  const pattern = document.getElementById('pattern-header');
  const fissures = document.querySelector('[data-section="analysis"] .section-header');
  if (pattern.getAttribute('aria-expanded') === 'true' && fissures.getAttribute('aria-expanded') === 'true')
    setPanelExpanded('pattern', false);
  return true;
}

function update() {
  const phase = batch.stopping && batch.phase === 'running' ? 'stopping' : batch.phase;
  setState({batch:{phase,mode:batch.mode,width:batch.width,...batch.progress,canDownload:phase === 'paused' && batch.sink.hasOutput}});
}

// Keep the Run/Stop button accessible while locking the rest of the interface.
function lock() {
  const locked = [];
  for (let node = button(); node !== document.body; node = node.parentElement) {
    for (const sibling of node.parentElement.children) {
      if (sibling !== node && !sibling.inert) {
        sibling.inert = true;
        locked.push(sibling);
      }
    }
  }
  return () => locked.forEach(el => { el.inert = false; });
}

async function download(batch) {
  const blob = await batch.sink.zip.generateAsync({type:'blob'});
  const filename = batch.phase === 'finished' && !batch.parts ? 'bark-results.zip' : 'bark-results-'+((batch.parts || 0)+1)+'.zip';
  downloadBlob(blob, filename);
}

function summary(job) {
  const lines = [t('batch.finished',job.progress)];
  if (job.flagged.length) {
    lines.push(t('v53.review',{n:job.flagged.length}));
    for (const f of job.flagged.slice(0,15)) lines.push(f.name+' — '+t('v53.'+f.status));
    if (job.flagged.length>15) lines.push(t('batch.more',{n:job.flagged.length-15}));
  }
  if (job.failed.length) lines.push(t('batch.failed'));
  for (const f of job.failed.slice(0,15)) lines.push(f.name+' — '+f.reason);
  if (job.failed.length > 15) lines.push(t('batch.more',{n:job.failed.length-15}));
  return lines.join('\n');
}

export function initBatch({load, analyze, release, single}) {
  const options = document.getElementById('batch-options');
  const mode = document.getElementById('batch-mode');
  function selectMode() {
    if (batch?.phase !== 'ready') return;
    batch.mode = mode.value;
    update();
    if (batch.mode !== 'pattern') setPanelExpanded('analysis', true);
    if (batch.mode !== 'fissure') setPanelExpanded('pattern', true);
  }
  // Native pickers can commit on input before change, especially after
  // a previous batch has reset the same select. Apply each value once.
  mode.oninput = mode.onchange = () => {
    if (batch?.mode !== mode.value) selectMode();
  };

  async function prepare(entries, folder) {
    const {pictures,duplicates,existing,remaining,partial} = inventory(entries);
    const overwrite = new Set();
    if (!pictures.length) return alert(t('batch.none'));
    if (duplicates.size) return alert(t('batch.duplicate',{name:[...duplicates][0]}));
    const width = await askImageWidthCm({ batchCount: pictures.length, zip: !folder }).catch(() => null);
    if (width === null) return;
    if (folder && partial.size) {
      if (!confirm(t('batch.partial',{n:partial.size}))) return;
      for (const f of partial) overwrite.add(stem(f.name));
    }
    let files = pictures;
    if (folder && existing.size) {
      const answer = prompt(t('batch.exists',{n:existing.size}),'2');
      if (answer !== '1' && answer !== '2') return;
      if (answer === '2') files = remaining;
      else for (const f of existing) overwrite.add(stem(f.name));
      if (!files.length) return alert(t('batch.all'));
    }
    const unlock = lock();
    button().disabled = true;
    batch = new Batch(files,width,outputSink(folder,undefined,overwrite));
    try {
      await load(files[0],width,'');
    } catch {
      release();
      alert(t('batch.preview'));
    } finally {
      unlock();
    }
    mode.value = 'fissure';
    selectMode();
    options.scrollIntoView({ block: 'nearest' });
  }

  // WebKit needs a live input throughout the native chooser handoff. Copy
  // the files before clearing it so selecting the same photos works again.
  const picker = document.getElementById('file-input-batch');
  picker.accept = imageAccept;
  picker.onchange = () => {
    const files = [...picker.files];
    picker.value = '';
    if (files.length) prepare(files, null).catch(err => alert(t('batch.error', { reason: err.message })));
  };

  document.getElementById('btn-open-batch').onclick = async () => {
    if (getState().busy || !leaveBatch()) return;
    try {
      if (window.showDirectoryPicker) {
        const folder = await window.showDirectoryPicker({mode:'readwrite'});
        const entries = [];
        for await (const handle of folder.values()) {
          if (handle.kind !== 'file') continue;
          entries.push(/\.(csv|bark)$/i.test(handle.name) ? await handle.getFile() : handle);
        }
        await prepare(entries,folder);
      } else {
        picker.click();
      }
    } catch (err) {
      if (err.name !== 'AbortError') alert(t('batch.error',{reason:err.message}));
    }
  };

  async function savePart(job) {
    await download(job);
    job.parts = (job.parts || 0) + 1;
    job.sink = outputSink(null);
    if (batch === job) update();
  }

  document.getElementById('btn-batch-download').onclick = async () => {
    if (!batch?.sink.hasOutput || batch.phase !== 'paused') return;
    const unlock = lock();
    button().disabled = true;
    try { await savePart(batch); }
    catch (error) { alert(t('batch.error',{reason:error.message})); }
    finally { unlock(); update(); }
  };

  return async () => {
    if (!batch) return single();
    if (batch.phase === 'running') {
      batch.stop();
      update();
      return;
    }
    const state = getState();
    const tone = state.fissureTone;
    if (batch.phase === 'finished' || (batch.mode !== 'pattern' && (!tone || state.opencvStatus !== 'ready'))) return;
    const patternSettings = batch.mode !== 'fissure' ? settingsFromForm(state) : null;
    if (batch.mode !== 'fissure' && !patternSettings) return;
    const unlock = lock();
    try {
      if (batch.sink.full) await savePart(batch);
      await batch.run(tone,{load,analyze,release,update,patternSettings,interrupted:()=>getState().opencvStatus==='error'});
      if (batch.phase === 'paused' && batch.sink.full) await savePart(batch);
      if (batch.phase === 'finished') {
        if (batch.sink.hasOutput) {
          try {
            await download(batch);
          } catch (err) {
            batch.phase = 'paused';
            update();
            throw err;
          }
        }
        alert(summary(batch));
        leaveBatch();
      }
    } catch (err) {
      alert(t('batch.error',{reason:err.message}));
    } finally {
      unlock();
    }
  };
}
