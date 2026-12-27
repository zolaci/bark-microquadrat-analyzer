import {imageAccept} from '../image/formats.js';
import { Batch, inventory, outputSink, stem } from '../io/batch.js';
import { getState, setState } from '../state/AppState.js';
import { t } from '../i18n/index.js';

let batch;
const button = () => document.getElementById('btn-run-analysis');

export function leaveBatch() {
  if (!batch) return true;
  if (batch.phase === 'running') return false;
  const message = batch.sink.hasOutput ? 'batch.leaveZip' : 'batch.leave';
  if (batch.phase === 'paused' && !confirm(t(message, batch.progress))) return false;
  batch = null;
  setState({batch:null});
  return true;
}

function update() {
  const phase = batch.stopping && batch.phase === 'running' ? 'stopping' : batch.phase;
  setState({batch:{phase,...batch.progress,canDownload:phase === 'paused' && batch.sink.hasOutput}});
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
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = batch.phase === 'finished' && !batch.parts ? 'bark-results.zip' : 'bark-results-'+((batch.parts || 0)+1)+'.zip';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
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
  async function prepare(entries, folder) {
    const {pictures,duplicates,existing,remaining,partial} = inventory(entries);
    const overwrite = new Set();
    if (!pictures.length) return alert(t('batch.none'));
    const raw = prompt(t('batch.width',{n:pictures.length}),'10');
    if (raw === null) return;
    const width = Number(raw.replace(',','.'));
    if (!(width >= 0.1 && width <= 1000)) return alert(t('batch.invalid'));
    if (duplicates.size) return alert(t('batch.duplicate',{name:[...duplicates][0]}));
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
    update();
    const section = document.querySelector('[data-section="analysis"]');
    section.querySelector('[aria-expanded="false"]')?.click();
    section.scrollIntoView({block:'nearest'});
  }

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
        alert(t('batch.zip'));
        const picker = document.createElement('input');
        picker.type = 'file';
        picker.multiple = true;
        picker.accept = imageAccept;
        picker.onchange = () => prepare([...picker.files],null)
          .catch(err => alert(t('batch.error',{reason:err.message})));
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
    const tone = getState().fissureTone;
    if (!tone || batch.phase === 'finished') return;
    const unlock = lock();
    try {
      if (batch.sink.full) await savePart(batch);
      await batch.run(tone,{load,analyze,release,update,interrupted:()=>getState().opencvStatus==='error'});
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
