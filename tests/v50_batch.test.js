import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import JSZip from 'jszip';
import rawCv from '@techstark/opencv-js';
import {waitForOpenCV} from '../src/algorithms/opencvLoader.js';
import {runFissurePipeline} from '../src/algorithms/fissurePipeline.js';
import {analyzePicture} from '../src/algorithms/analyzePicture.js';
import {Batch,inventory,outputSink} from '../src/io/batch.js';
import {buildCsvString} from '../src/io/csv.js';

const entries = names => names.split(' ').map(name => ({name}));

test('sorted pictures, duplicate stems, skip only completed pairs or overwrite all', () => {
  const list = inventory(entries('b.bmp a.jpg b.bark a.csv a.bark A.TIFF c.txt'));
  assert.deepEqual([...list.duplicates],['a']);
  assert.deepEqual(list.pictures.map(f=>f.name),['A.TIFF','a.jpg','b.bmp']);
  assert.deepEqual(list.remaining.map(f=>f.name),['A.TIFF','b.bmp']);
});

test('tone gate, stop after save, resume, continue past load and write errors', async () => {
  const saved = [], phases = [];
  let releases = 0;
  const job = new Batch(entries('a.jpg b.png c.bmp d.tif'),10,{
    save(name) {
      if (name==='c') throw Error('disk');
      saved.push(name);
    },
  });
  const actions = {
    update:job=>phases.push(job.phase),
    release:()=>releases++,
    load(file) {
      if (file.name==='b.png') throw Error('read');
      return file;
    },
    analyze(file) {
      if (file.name==='a.jpg') job.stop();
      return file;
    },
  };
  await job.run('',actions);
  assert.equal(job.phase,'ready');
  await job.run('Dark',actions);
  assert.equal(job.phase,'paused');
  assert.deepEqual(saved,['a']);
  await job.run('Dark',actions);
  assert.deepEqual(phases,['running','paused','running','running','running','finished']);
  assert.deepEqual(saved,['a','d']);
  assert.deepEqual(job.failed.map(f=>f.reason),['read','disk']);
  assert.equal(releases,4);
  assert.equal(job.progress.saved,2);
});

test('single and batch use identical pipeline calls and produce matching sessions and CSV', async t => {
  const {cv} = await waitForOpenCV(rawCv);
  const g = JSON.parse(fs.readFileSync('tests/golden_pipeline/case_e_h.json'));
  const pipeline = t.mock.fn((image,params)=>runFissurePipeline(cv,image,params));
  const input = {
    imageData:{data:Uint8ClampedArray.from(g.rgba),width:g.w,height:g.h},
    imageInfo:{filename:'a.png'},analysis:{},params:{...g.params,analyzeSides:false},
    pxPerCm:g.pxcm,fissureTone:g.tone,
  };
  const analyze = async state => ({...state,analysis:await analyzePicture(state,pipeline)});
  const single = await analyze(input);
  const encode = () => Uint8Array.of(1);
  const sink = outputSink(null,{encodeImage:encode,encodeMask:encode,outputType:'uint8array'});
  const job = new Batch(entries('a.png b.png'),10,sink);
  await job.run(g.tone,{
    load: (file,width)=>({...input,imageInfo:{filename:file.name},pxPerCm:g.w/width}),
    analyze,release(){},update(){},
  });
  assert.deepEqual(job.failed,[]);
  assert.equal(pipeline.mock.callCount(),3);
  assert.deepEqual(pipeline.mock.calls[0].arguments,pipeline.mock.calls[1].arguments);
  const zip = await JSZip.loadAsync(await sink.zip.generateAsync({type:'uint8array'}));
  assert.deepEqual(Object.keys(zip.files).sort(),['a.bark','a.csv','b.bark','b.csv']);
  for (const base of ['a','b']) {
    assert.equal(await zip.file(base+'.csv').async('string'),
      buildCsvString({...single,imageInfo:{filename:base+'.png'}}));
    const session = await JSZip.loadAsync(await zip.file(base+'.bark').async('uint8array'));
    const json = JSON.parse(await session.file('session.json').async('string'));
    assert.deepEqual(json.vx_records,single.analysis.vxRecords);
    assert.deepEqual(json.fissure_metrics,single.analysis.fissureMetrics);
  }
  const events = [];
  const files = new Set();
  let fail = true;
  const folder = {
    async getFileHandle(name,{create}) {
      if (!create && !files.has(name)) throw new DOMException('Missing','NotFoundError');
      files.add(name);
      return {createWritable:async()=>({
        write(){events.push(name); if(fail && name.endsWith('.csv')) throw Error('disk');},
        close(){events.push('close');},async abort(){events.push('abort');},
      })};
    },
    async removeEntry(name) { files.delete(name); },
  };
  const codecs = {encodeImage:encode,encodeMask:encode,outputType:'uint8array'};
  await assert.rejects(outputSink(folder,codecs).save('a',single),/disk/);
  assert.deepEqual(events,['a.bark.pending','close','a.bark','close','a.csv','abort']);
  assert.ok(files.has('a.bark.pending'));
  fail = false;
  await assert.rejects(outputSink(folder,codecs).save('a',single),/already exists/);
  await outputSink(folder,codecs,new Set(['a'])).save('a',single);
  assert.deepEqual([...files],['a.bark','a.csv']);
});
