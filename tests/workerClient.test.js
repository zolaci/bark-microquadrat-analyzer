import test from 'node:test';
import assert from 'node:assert/strict';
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
