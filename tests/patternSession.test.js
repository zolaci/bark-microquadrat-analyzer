import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { outputSink } from '../src/io/batch.js';
import { buildCsvString, parseCsv, mergeCsvTexts } from '../src/io/csv.js';
import { createBarkArchive, decodeBarkArchive, loadBarkSession } from '../src/io/session.js';
import { defaultSettings, newPattern, appendObjects, withDetections } from '../src/pattern/model.js';
import { getInitialAnalysisState } from '../src/state/AppState.js';
import { formatted } from '../js/v53/result.js';

// Exercise the real .bark and batch ZIP writers without browser PNG codecs.
const frame = { width: 100, height: 100 };
const codecs = {
  outputType: 'uint8array',
  encodeImage: image => new Uint8Array(image.data),
  decodeImage: data => ({ imageData: { ...frame, data } }),
  encodeMask: mask => mask.data,
  decodeMask: data => ({ ...frame, data }),
};

function sample(area) {
  const imageInfo = { ...frame, filename: 'quadrat.png' };
  const pxPerCm = 10;
  const analysis = getInitialAnalysisState();
  if (area !== 'whole') {
    const mask = predicate => ({ ...frame, data: Uint8Array.from({ length: 10000 },
      (_, i) => predicate(i % 100) ? 255 : 0) });
    const reverse = area === 'fissure';
    Object.assign(analysis, {
      status: 'ok', snapshot: { ...imageInfo, metadata: {} }, paramsUsed: { pxPerCm },
      network: { ridge: 50, fissure: 50 },
      ridgeMask: mask(x => (x < 50) !== reverse), fissureMask: mask(x => (x >= 50) !== reverse),
    });
  }
  const edited = appendObjects(newPattern({ ...defaultSettings, area, marginMm: 10 }), [
    { points: [[20, 25]], kind: 'knob', source: 'manual', status: 'accepted' },
    { points: [[30, 55]], kind: 'other', source: 'manual', status: 'rejected' },
  ]);
  const pattern = withDetections(edited, {
    method: 'groups', truncated: false, examples: [1, 2],
    objects: [{ points: [[30,20],[35,14],[40,20],[35,26]], kind: 'lenticel', score: 0.79 }],
  }, frame.width, frame.height);
  return { imageData: { ...frame, data: new Uint8Array(40000) }, imageInfo, pxPerCm, analysis, pattern };
}

for (const area of ['whole', 'ridge', 'fissure']) {
  test('batch .bark records every 4/b result alongside its geometry and CSV — ' + area, async () => {
    const state = sample(area);
    const sink = outputSink(null, codecs);
    await sink.save('quadrat', state);
    const file = await sink.zip.file('quadrat.bark').async('uint8array');
    const decoded = await decodeBarkArchive(file, codecs);
    assert.deepEqual(decoded.pattern, state.pattern);
    const { pattern_summary: report, summary } = decoded.session;
    if (area !== 'whole') {
      assert.deepEqual(decoded.analysis.ridgeMask, state.analysis.ridgeMask);
      assert.equal(summary.Ridge_Area_cm2, 50);
    } else assert.deepEqual(summary, {});
    assert.equal(report.Pattern_area, area);
    assert.equal(report.Pattern_areaCm2, area !== 'whole' ? 32 : 64);
    assert.equal(report.Pattern_count, 2);
    assert.equal(report.Pattern_reviewed_count, 1);
    assert.equal(report.Pattern_rejected, 1);
    assert.equal(report.Pattern_meanAreaMm2, 60);
    assert.equal(report.Pattern_reviewed_meanAreaMm2, null);
    const [names, values] = parseCsv(await sink.zip.file('quadrat.csv').async('string'));
    assert.deepEqual(Object.keys(report), names.filter(k => k.startsWith('Pattern_')));
    for (const [k,v] of Object.entries(report)) assert.equal(formatted(v), values[names.indexOf(k)], k);
  });
}

test('combined sessions reopen on the selected analysis without losing the other masks', async () => {
  for (const analysisView of ['pattern', 'fissure']) {
    const state = { ...sample('ridge'), analysisView };
    const archive = await createBarkArchive(state, codecs);
    const restored = await decodeBarkArchive(archive, codecs);
    assert.equal(restored.analysisView, analysisView);
    assert.deepEqual(restored.pattern, state.pattern);
    assert.deepEqual(restored.analysis.fissureMask, state.analysis.fissureMask);
    const zip = await JSZip.loadAsync(archive);
    delete restored.session.analysis_view;
    zip.file('session.json', JSON.stringify(restored.session));
    const legacy = await decodeBarkArchive(await zip.generateAsync({type:'uint8array'}), codecs);
    assert.equal(legacy.analysisView, 'pattern');
  }
  const onlyPattern = { ...sample('whole'), analysisView:'fissure' };
  const restored = await loadBarkSession(await createBarkArchive(onlyPattern, codecs), codecs);
  assert.equal(restored.analysisView, 'pattern');
});

test('only independent patterns can reopen when the 4/a partition cannot be restored', async () => {
  const damaged = { ...codecs, pipeline: async () => ({ status: 'incomplete' }) };
  const state = { ...sample('ridge'), analysisView: 'fissure' };
  const restricted = await createBarkArchive(state, codecs);
  await assert.rejects(loadBarkSession(restricted, damaged), /requires the selected 4\/a mask/);

  state.pattern = sample('whole').pattern;
  const independent = await createBarkArchive(state, codecs);
  const reopened = await loadBarkSession(independent, damaged);
  assert.equal(reopened.analysis.status, 'incomplete');
  assert.equal(reopened.analysisView, 'pattern');
  assert.deepEqual(reopened.pattern, state.pattern);
});

test('older sessions and stale pattern summaries remeasure from saved decisions and geometry', async () => {
  const state = sample('whole');
  const zip = await JSZip.loadAsync(await createBarkArchive(state, codecs));
  const session = JSON.parse(await zip.file('session.json').async('string'));
  for (const snapshot of [undefined, { Pattern_count: 900, Pattern_area: 'ridge' }]) {
    zip.file('session.json', JSON.stringify({ ...session, pattern_summary: snapshot }));
    const restored = await loadBarkSession(await zip.generateAsync({ type: 'uint8array' }), codecs);
    assert.equal(buildCsvString(restored), buildCsvString(state));
    const saved = await decodeBarkArchive(await createBarkArchive(restored, codecs), codecs);
    assert.deepEqual(saved.session.pattern_summary, session.pattern_summary);
  }
});

test('one-scale results keep their provenance in .bark, CSV and mixed exports', async () => {
  const ordinary = sample('whole');
  const state = { ...ordinary, rectification:{ lines:[], locked:true, singleScale:'above' } };
  const saved = await createBarkArchive(state, codecs);
  const reopened = await loadBarkSession(saved, codecs);
  assert.equal(reopened.rectification.singleScale,'above');
  const text = buildCsvString(reopened);
  const merged = mergeCsvTexts([{name:'single.csv',text},{name:'plain.csv',text:buildCsvString(ordinary)}]);
  const [headers,one,plain] = parseCsv(merged.csvString);
  const key = headers.indexOf('Rectification');
  assert.equal(one[key],'single_scale_above');
  assert.equal(plain[key],'');
});

for (const target of ['stripe','scale','plate']) {
  test(target+' survives combined archive and CSV without changing fissures', async () => {
    const state=sample('ridge');
    state.analysis.paramsUsed.refineChannels=true;
    state.analysis.methodRevision='1.0-r8-channels';
    state.pattern=withDetections(newPattern({...defaultSettings, target}),{
      method:target, truncated:false, objects:[{kind:target, score:0.9, points:[[15,0],[24,0],[24,100],[15,100]]}],
    },100,100);
    const bytes=await createBarkArchive(state,codecs);
    const decoded=await decodeBarkArchive(bytes,codecs);
    assert.deepEqual(decoded.pattern,state.pattern);
    assert.deepEqual(decoded.analysis.fissureMask,state.analysis.fissureMask);
    assert.equal(decoded.analysis.paramsUsed.refineChannels,true);
    assert.ok(!decoded.params.refineChannels, 'a historical mask must not silently enable refinement for new runs');
    const [names,row]=parseCsv(buildCsvString(state));
    assert.equal(row[names.indexOf('Pattern_'+target+'Count')],'1');
    assert.equal(row[names.indexOf('Pattern_edgeCount')],'1');
    assert.equal(row[names.indexOf('Pattern_reviewed_count')],'0');
    // Simulate the previous schema without the new surface columns.
    const keep=names.map(n=>!/^Pattern_(reviewed_)?(stripe|plate|scale)/.test(n));
    const legacy=[names,row].map(r=>r.filter((_,i)=>keep[i]).join(',')).join('\n');
    const merged=mergeCsvTexts([{name:'old.csv',text:legacy},{name:'new.csv',text:buildCsvString(state)}]);
    assert.equal(merged.rowCount,2);
  });
}
