import test from 'node:test';
import assert from 'node:assert/strict';
import { searchPatterns } from '../src/pattern/search.js';
import { defaultSettings, newPattern } from '../src/pattern/model.js';
import {
  initAnalysisWorker, retryAnalysisWorker, getOpenCVStatus, runFissureAnalysisInWorker,
} from '../src/workers/workerClient.js';

test('worker deadlines reject outstanding promises and late events cannot undo a retry', async t => {
  const original = globalThis.Worker;
  t.after(() => {
    if (original === undefined) delete globalThis.Worker;
    else globalThis.Worker = original;
  });
  t.mock.timers.enable({apis:['setTimeout']});
  let current;
  globalThis.Worker = class extends EventTarget {
    constructor() { super(); current = this; }
    postMessage() {}
    terminate() { this.terminated = true; }
    status(status) {
      this.dispatchEvent(new MessageEvent('message',{data:{type:'opencv-status',status}}));
    }
  };
  const startup = initAnalysisWorker();
  const first = current;
  t.mock.timers.tick(120_000);
  await assert.rejects(startup, /startup timed out/);
  assert.ok(first.terminated);
  const retry = retryAnalysisWorker();
  first.status('ready');
  assert.equal(getOpenCVStatus().status, 'loading');
  current.status('ready');
  await retry;
  const image = {data:new Uint8ClampedArray(4),width:1,height:1};
  const jobs = [1,2].map(() => assert.rejects(runFissureAnalysisInWorker(image, {}), /timed out/));
  t.mock.timers.tick(300_000);
  await Promise.all(jobs);
  assert.ok(current.terminated);
  assert.equal(getOpenCVStatus().status,'error');
  const next = retryAnalysisWorker();
  current.status('ready');
  await next;
  t.mock.timers.tick(300_000);
  assert.equal(getOpenCVStatus().status,'ready');
});

test('pattern workers recover from missing messages and respect cancellation before and during a run', async t => {
  const original = globalThis.Worker;
  t.after(() => {
    if (original === undefined) delete globalThis.Worker;
    else globalThis.Worker = original;
  });
  t.mock.timers.enable({apis:['setTimeout']});
  let current;
  globalThis.Worker = class {
    constructor() { current = this; }
    postMessage() {}
    terminate() { this.terminated = true; }
  };
  const frame = {width:100, height:100};
  const state = {imageInfo:frame, imageData:{...frame, data:new Uint8ClampedArray(40000)}, pxPerCm:10};
  const pattern = newPattern(defaultSettings);
  const controller = new AbortController();
  const start = () => searchPatterns(state, pattern, {signal:controller.signal});
  const first = start();
  t.mock.timers.tick(250_000);
  current.onmessage({data:{percent:42}});
  t.mock.timers.tick(250_000);
  assert.ok(!current.terminated);
  t.mock.timers.tick(50_000);
  await assert.rejects(first, /timed out/);
  assert.ok(current.terminated);
  const second = start();
  current.onmessage({data:{result:{objects:[],method:'contrast'}}});
  assert.equal((await second).run.found, 0);
  assert.ok(current.terminated);
  const third = start();
  controller.abort();
  await assert.rejects(third, {name:'AbortError'});
  assert.ok(current.terminated);
  const previous = current;
  await assert.rejects(start(), {name:'AbortError'});
  assert.equal(current, previous);
  assert.equal(pattern.run, null);
});
