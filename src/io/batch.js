import {MAX_ZIP_BYTES} from '../algorithms/limits.js';
import {imageFormat} from '../image/formats.js';
import {flagged} from '../../js/v53/result.js';
import JSZip from 'jszip';
import { createBarkArchive } from './session.js';
import { buildCsvString } from './csv.js';

export const stem = name => name.replace(/\.[^.]+$/, '');

export function inventory(entries) {
  const names = new Set(entries.map(f => f.name));
  const pictures = entries.filter(f => imageFormat({name:f.name}))
    .sort((a,b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  const seen = new Set(), duplicates = new Set();
  const existing = new Set(), partial = new Set();
  const files = new Map(entries.map(f => [f.name,f]));
  for (const file of pictures) {
    const base = stem(file.name);
    const key = base.toLowerCase();
    if (seen.has(key)) duplicates.add(key);
    seen.add(key);
    const bark = files.get(base+'.bark'), csv = files.get(base+'.csv');
    const pending = names.has(base+'.bark.pending');
    if (!pending && bark && csv && bark.size !== 0 && csv.size !== 0) existing.add(file);
    else if (pending || bark || csv) partial.add(file);
  }
  return {pictures, duplicates, existing, partial, remaining:pictures.filter(f => !existing.has(f))};
}

async function write(folder, name, data) {
  const file = await folder.getFileHandle(name, {create:true});
  const stream = await file.createWritable();
  try {
    await stream.write(data);
    await stream.close();
  } catch (error) {
    await stream.abort().catch(() => {});
    throw error;
  }
}

// Directory writes cannot commit two files atomically. A pending marker
// makes an interrupted pair distinguishable from a completed one after restart.
async function savePair(folder,base,bark,csv,overwrite) {
  const marker = base+'.bark.pending';
  if (typeof folder.removeEntry !== 'function') throw Error('Folder cannot manage pending exports.');
  if (!overwrite) {
    for (const suffix of ['.bark','.csv','.bark.pending']) {
      try {
        await folder.getFileHandle(base+suffix, {create:false});
        throw Error('Output already exists: '+base+suffix);
      } catch (error) {
        if (error.name !== 'NotFoundError') throw error;
      }
    }
  }
  await write(folder,marker,'Incomplete Bark export');
  await write(folder,base+'.bark',bark);
  await write(folder,base+'.csv',csv);
  await folder.removeEntry(marker);
}

export function outputSink(folder, codecs, overwrite = new Set()) {
  const zip = folder ? null : new JSZip();
  const used = new Set();
  let bytes = 0;
  return {
    zip,
    get full() { return bytes >= MAX_ZIP_BYTES / 2; },
    get hasOutput() { return bytes > 0; },
    async save(base, state) {
      const key = base.toLowerCase();
      if (used.has(key)) throw Error('Duplicate output name: '+base);
      const csv = buildCsvString(state);
      const bark = await createBarkArchive(state, codecs);
      if (folder) {
        await savePair(folder,base,bark,csv,overwrite.has(base));
      } else {
        bytes += (bark.size ?? bark.byteLength) + csv.length * 2;
        zip.file(base+'.bark', bark);
        zip.file(base+'.csv', csv);
      }
      used.add(key);
    },
  };
}

export class Batch {
  constructor(files, width, sink) {
    this.files = files;
    this.width = width;
    this.sink = sink;
    this.phase = 'ready';
    this.done = 0;
    this.failed = [];
    this.flagged = [];
    this.stopping = false;
  }

  get progress() {
    return {done:this.done, total:this.files.length, saved:this.done-this.failed.length};
  }

  stop() {
    if (this.phase === 'running') this.stopping = true;
  }

  async run(tone, {load, analyze, release, update, interrupted}) {
    if (!tone || !['ready','paused'].includes(this.phase)) return;
    this.phase = 'running';
    this.stopping = false;
    while (this.done < this.files.length && !this.stopping) {
      update(this);
      const file = this.files[this.done];
      try {
        const input = await load(file, this.width, tone);
        const state = await analyze(input);
        await this.sink.save(stem(file.name), state);
        if (flagged(state.analysis?.status)) this.flagged.push({name:file.name,status:state.analysis.status});
      } catch (error) {
        if (interrupted?.()) {
          this.stopping = true;
          break; // Retry the same image after the worker restarts.
        }
        this.failed.push({name:file.name, reason:error.message || String(error)});
      } finally {
        release();
      }
      this.done++;
      if (this.sink.full) this.stopping = true;
    }
    this.stopping = false;
    this.phase = this.done === this.files.length ? 'finished' : 'paused';
    update(this);
  }
}
