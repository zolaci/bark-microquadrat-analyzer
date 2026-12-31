import test from 'node:test';
import assert from 'node:assert/strict';
import { Batch, analyzeBatchPatterns } from '../src/io/batch.js';
import { t } from '../src/i18n/index.js';
import { detectPatterns } from '../src/pattern/detect.js';
import { defaultSettings, newPattern, withDetections } from '../src/pattern/model.js';
import { patternResults } from '../src/pattern/results.js';

const photos = [{ name: 'left.png' }, { name: 'right.png' }];

// Both photos have a dark ellipse on the left. Only the second has one on
// the right, where its own ridge lies. The two ridge areas also differ.
function load({ name, height = 200 }, widthCm, fissureTone) {
  const width = 400;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const inside = ((x % 200 - 100) / 24) ** 2 + ((y - 100) / 10) ** 2 <= 1;
    const value = inside && (x < 200 || name === 'right.png') ? 60 : 160;
    data.set([value, value, value, 255], 4 * (y * width + x));
  }
  return {
    imageInfo: { width, height, filename: name }, imageData: { width, height, data },
    pxPerCm: width / widthCm, fissureTone, analysis: { status: 'not_run' },
  };
}

function classify(input) {
  const { width, height, filename } = input.imageInfo;
  const data = Uint8Array.from({ length: width * height }, (_, i) =>
    (filename === 'right.png' ? i % width >= 240 : i % width < 200) ? 255 : 0);
  const fissureMask = { width, height, data: data.map(v => 255 - v) };
  return { ...input, analysis: { status: 'ok', fissureMask, ridgeMask: { width, height, data } } };
}

// Run the real detector without requiring a browser Worker in Node.
function search({ imageData, pxPerCm, analysis }, pattern) {
  const result = detectPatterns(imageData, pxPerCm, pattern.settings, pattern.objects, undefined, analysis[pattern.settings.area + 'Mask']);
  return withDetections(pattern, result, imageData.width, imageData.height);
}

test('4/b batch starts each image with a new inventory and no training examples', async () => {
  const input = load(photos[0], 10, '');
  input.pattern = search(input, newPattern(defaultSettings));
  input.pattern.objects[0].status = 'accepted';
  const settings = { ...defaultSettings, marginMm: 1 };
  const output = await analyzeBatchPatterns(input, settings, search);
  assert.equal(input.pattern.objects[0].status, 'accepted');
  assert.deepEqual(output.pattern.objects.map(o => [o.id, o.status]), [[1, 'pending']]);
  assert.deepEqual(output.pattern.settings, { ...settings, useExamples: false });
  assert.equal(settings.useExamples, true);
  assert.equal(output.patternLayers.areaLayer, true);
  assert.equal(output.analysisView, 'pattern');
});

test('4/b needs no fissure tone or classifier and resumes after saving the current picture', async () => {
  const saved = [];
  const job = new Batch(photos, 10, { save: (name, state) => saved.push([name, state]) });
  job.mode = 'pattern';
  let released = 0;
  const actions = {
    load, patternSettings: defaultSettings, update() {}, release() { released++; },
    search(input, pattern) {
      if (!saved.length) job.stop();
      return search(input, pattern);
    },
  };
  await job.run('', actions);
  assert.equal(job.phase, 'paused');
  assert.deepEqual(job.progress, { done: 1, total: 2, saved: 1 });
  await job.run('Dark', actions);
  assert.equal(job.phase, 'finished');
  assert.deepEqual(job.failed, []);
  assert.equal(released, 2);
  assert.deepEqual(saved.map(([name, s]) => [name, s.fissureTone, s.analysis.status, s.pattern.run.found]),
    [['left', '', 'not_run', 1], ['right', '', 'not_run', 2]]);
});

for (const area of ['whole', 'ridge', 'fissure']) {
  test('combined batch requires tone and uses each new classification for ' + area, async () => {
    const saved = [];
    const job = new Batch(photos, 10, { save: (_, state) => saved.push(state) });
    job.mode = 'both';
    const actions = {
      load, analyze: classify, patternSettings: { ...defaultSettings, area }, search, update() {}, release() {},
    };
    await job.run('', actions);
    assert.equal(job.phase, 'ready');
    assert.equal(saved.length, 0);
    await job.run('Dark', actions);
    assert.deepEqual(job.failed, []);
    assert.deepEqual(job.progress, { done: 2, total: 2, saved: 2 });
    assert.ok(saved.every(s => s.fissureTone === 'Dark' && s.analysis.status === 'ok'));
    assert.ok(saved.every(s => s.patternLayers.areaLayer === (area !== 'whole')));
    const results = saved.map(patternResults);
    assert.deepEqual(results.map(r => [r.summary.count, r.summary.areaCm2]),
      area === 'fissure' ? [[0, 25], [1, 30]] : area === 'ridge' ? [[1, 25], [1, 20]] : [[1, 50], [2, 50]]);
    if (area === 'fissure') return assert.ok(results[1].entries[0].center[0] < 200);
    assert.ok(results[0].entries[0].center[0] < 200);
    assert.ok(results[1].entries.at(-1).center[0] > 240);
  });
}

test('4/b alone rejects a ridge-only job before opening any picture', async () => {
  const job = new Batch(photos, 10, {});
  job.mode = 'pattern';
  await assert.rejects(job.run('', { patternSettings: { ...defaultSettings, area: 'ridge' } }),
    { message: t('pattern.invalidSettings') });
  assert.equal(job.phase, 'ready');
  assert.equal(job.done, 0);
});

test('combined batch skips a missing ridge mask and a margin too wide for a photo, then continues', async () => {
  const files = [{ name: 'missing.png' }, { name: 'short.png', height: 40 }, photos[1]];
  const saved = [];
  const job = new Batch(files, 10, { save: (name, state) => saved.push([name, state]) });
  job.mode = 'both';
  let released = 0;
  await job.run('Dark', {
    load, search, update() {}, release() { released++; },
    patternSettings: { ...defaultSettings, area: 'ridge', marginMm: 5 },
    analyze: input => input.imageInfo.filename === 'missing.png' ? input : classify(input),
  });
  assert.equal(job.phase, 'finished');
  assert.equal(released, files.length);
  assert.deepEqual(job.failed, [
    { name: 'missing.png', reason: t('pattern.noRidges') },
    { name: 'short.png', reason: t('pattern.invalidSettings') },
  ]);
  assert.deepEqual(saved.map(([name]) => name), ['right']);
  assert.equal(patternResults(saved[0][1]).summary.areaCm2, 14);
});

test('a ZIP part cannot be downloaded twice or resumed mid-save, and a failed save can be retried', async () => {
  const sink = {hasOutput:true, full:true};
  const job = new Batch(photos, 10, sink);
  job.mode = 'pattern';
  job.phase = 'paused';
  job.done = 1;
  const phases = [];
  const update = state => phases.push(state.phase);
  const wait = Promise.withResolvers();
  let downloads = 0;
  const download = () => { downloads++; return wait.promise; };
  const write = job.savePart(download, update);
  assert.equal(job.phase, 'saving');
  await job.savePart(download, update);
  await job.run('', {patternSettings:defaultSettings});
  assert.equal(job.done, 1);
  assert.equal(downloads, 1);
  wait.reject(new Error('Cannot create ZIP'));
  await assert.rejects(write, /Cannot create ZIP/);
  assert.equal(job.phase, 'paused');
  assert.equal(job.sink, sink);
  assert.equal(job.parts, 0);
  await job.savePart(async state => {
    assert.equal(state.sink, sink);
    downloads++;
  }, update);
  assert.deepEqual(phases, ['saving','paused','saving','paused']);
  assert.equal(job.parts, 1);
  assert.equal(downloads, 2);
  assert.equal(job.sink.hasOutput, false);
});
