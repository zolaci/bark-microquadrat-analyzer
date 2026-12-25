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
  const existing = new Set();
  for (const file of pictures) {
    const base = stem(file.name);
    const key = base.toLowerCase();
    if (seen.has(key)) duplicates.add(key);
    seen.add(key);
    if (names.has(base+'.bark') && names.has(base+'.csv')) existing.add(file);
  }
  return {pictures, duplicates, existing, remaining:pictures.filter(f => !existing.has(f))};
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

export function outputSink(folder, codecs) {
  const zip = folder ? null : new JSZip();
  return {
    zip,
    async save(base, state) {
      const csv = buildCsvString(state);
      const bark = await createBarkArchive(state, codecs);
      if (folder) {
        await write(folder, base+'.bark', bark);
        await write(folder, base+'.csv', csv);
      } else {
        zip.file(base+'.bark', bark);
        zip.file(base+'.csv', csv);
      }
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

  async run(tone, {load, analyze, release, update}) {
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
        this.failed.push({name:file.name, reason:error.message || String(error)});
      } finally {
        release();
      }
      this.done++;
    }
    this.stopping = false;
    this.phase = this.done === this.files.length ? 'finished' : 'paused';
    update(this);
  }
}
