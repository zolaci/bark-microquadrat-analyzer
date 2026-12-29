import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, buildCsvString, canExportCsv, CSV_HEADERS, mergeCsvTexts } from '../src/io/csv.js';
import { createBarkArchive, decodeBarkArchive, loadBarkSession } from '../src/io/session.js';
import { shapeLabel, statisticsHTML } from '../src/pattern/presentation.js';
import {
  appendObjects, defaultLayers, defaultSettings, hull, MAX_OBJECTS, MAX_VERTICES,
  newPattern, restorePatterns, splitOutline, validOutline, withDetections,
} from '../src/pattern/model.js';
import { patternResults } from '../src/pattern/results.js';
import { getInitialAnalysisState } from '../src/state/AppState.js';

const frame = { width: 100, height: 80 };
const diamond = [[40, 30], [60, 25], [80, 30], [60, 35]];
const suggestion = { points: diamond, kind: 'lenticel', score: 0.81 };
const manual = { points: [[10, 10]], source: 'manual', kind: 'knob', status: 'accepted' };
const search = (pattern, objects = [suggestion]) =>
  withDetections(pattern, { objects, truncated: false,
    examples: pattern.objects.filter(o => o.status !== 'pending').map(o => o.id) }, frame.width, frame.height);

function fixture() {
  const examples = appendObjects(newPattern(defaultSettings), [
    manual, { ...manual, points: [[20, 20]], status: 'rejected' },
  ]);
  return {
    imageInfo: { ...frame, filename: 'minta.png' },
    imageData: { ...frame, data: new Uint8ClampedArray(frame.width * frame.height * 4) },
    pxPerCm: 20,
    rectification: { locked: true },
    analysis: getInitialAnalysisState(),
    metadata: {
      id: '=1+2', species: 'Populus alba', orientation: 'East',
      circumference_cm: '62.83', dbh_cm: '20', bark_thickness_mm: '4.5',
      comment: 'árnyék, "bal"\nminta',
    },
    pattern: search(examples),
    patternLayers: { ...defaultLayers, numbers: true, rejected: true },
  };
}

function rows(state) {
  const [headers, ...records] = parseCsv(buildCsvString(state));
  assert.equal(records.length, 1);
  assert.equal(headers.some(k => /median|iqr/i.test(k)), false);
  assert.equal(new Set(headers).size, headers.length);
  return records.map(row => {
    assert.equal(row.length, headers.length);
    return Object.fromEntries(headers.map((name, i) => [name, row[i]]));
  });
}

test('new searches replace only pending suggestions and cap the total without reusing IDs', () => {
  const { pattern } = fixture();
  const again = search(pattern);
  assert.deepEqual(again.run.examples, [1, 2]);
  assert.deepEqual(again.objects.map(o => o.id), [1, 2, 4]);
  assert.deepEqual(again.objects.slice(0, 2), pattern.objects.slice(0, 2));
  const disabled = { ...again, settings: { ...again.settings, useExamples: false } };
  const full = search(disabled, Array(MAX_OBJECTS).fill(suggestion));
  assert.deepEqual(full.run.examples, []);
  assert.equal(full.run.truncated, true);
  assert.equal(full.run.found, MAX_OBJECTS - 2);
  assert.equal(full.objects.length, MAX_OBJECTS);
  assert.throws(() => appendObjects(full, [manual]), /Too many/);
  assert.throws(() => search(pattern, [{ ...suggestion, score: NaN }]), /Invalid/);
});

test('split and convex merge preserve a diamond and avoid disconnected or degenerate cuts', () => {
  const pieces = splitOutline(diamond, [60, 10], [60, 50]);
  assert.equal(pieces.length, 2);
  assert.ok(pieces.every(points => validOutline(points, 100, 80)));
  assert.deepEqual(hull(pieces.flat()), diamond);
  assert.equal(splitOutline(diamond, [40, 10], [40, 50]), null);
  assert.equal(splitOutline(diamond, [60, 30], [60, 30]), null);
  const u = [[0, 0], [10, 0], [10, 10], [7, 10], [7, 3], [3, 3], [3, 10], [0, 10]];
  assert.equal(splitOutline(u, [0, 5], [10, 5]), null);
});

test('a single pattern CSV row retains reviewed and overall measurements, area and metadata', () => {
  const state = fixture();
  const [row] = rows(state);
  assert.equal(canExportCsv(state), true);
  assert.equal(canExportCsv({ ...state, pattern: null }), false);
  assert.equal(row.Pattern_area, 'whole');
  assert.equal(row.Pattern_areaCm2, '20');
  assert.equal(row.Pattern_reviewed_count, '1');
  assert.equal(row.Pattern_reviewed_densityPer100Cm2, '5');
  assert.equal(row.Pattern_count, '2');
  assert.equal(row.Pattern_densityPer100Cm2, '10');
  assert.equal(row.Pattern_reviewed_meanAreaMm2, '');
  assert.equal(row.Pattern_meanAreaMm2, '50');
  assert.equal(row.Pattern_otherShapeCount, '1');
  assert.equal(row.Pattern_diamondCount, '1');
  assert.equal(row.Pattern_transversePct, '100');
  assert.equal(row.Comment, state.metadata.comment);
  assert.equal(row.Sample_ID, "'=1+2");
  assert.equal(row.DBH_cm, '20');
  assert.equal(row.Circumference_cm, '62.83');
  assert.equal(row.Bark_thickness_mm, '4.5');
  assert.equal(row.Image_Name, 'minta.png');
  assert.equal(row.Scale_px_per_cm, '20');
  assert.equal(row.Image_Area_cm2, '20');
  assert.equal('Total_Fissures' in row, false);
  assert.deepEqual([row.Pattern_accepted, row.Pattern_pending, row.Pattern_rejected], ['1', '1', '1']);
  const html = statisticsHTML(state);
  assert.equal(shapeLabel('unknown'), 'Other');
  assert.match(html, /<dt>Other<\/dt><dd>1<\/dd>/);
  assert.doesNotMatch(html, /median|iqr/i);
  assert.doesNotMatch(html, /pattern-totals|Provisional|Cover uses drawn footprints/);
  assert.match(html, /<dt>Count<\/dt><dd>2<\/dd>/);
  assert.match(html, /<dt>Density per 100 cm²<\/dt><dd>10<\/dd>/);
  assert.match(html, /<dt>Cover<\/dt><dd>2\.5%<\/dd>/);
  assert.match(html, /<dt>Centres without outlines<\/dt><dd>1<\/dd>/);
  assert.match(html, /<dd>Microquadrat<\/dd>/);
});

test('one combined row distinguishes overall area and sampled ridge area, including when merged', () => {
  const state = fixture();
  const patternOnly = buildCsvString(state);
  state.analysis = { ...state.analysis, status: 'ok', network: { ridge: 10, fissure: 10 },
    snapshot: { ...state.imageInfo, metadata: state.metadata },
    paramsUsed: { pxPerCm: state.pxPerCm, kernelCm: 0.05, minAreaCm2: 0.15, minLineLengthCm: 0.05 },
    ridgeMask: { ...frame, data: Uint8Array.from({ length: 8000 }, (_, i) => i % 100 >= 50 ? 255 : 0) },
  };
  state.pattern.settings.area = 'ridge';
  const [row] = rows(state);
  assert.equal(row.Image_Area_cm2, '20');
  assert.equal(row.Ridge_Area_cm2, '10');
  assert.equal(row.Kernel_cm, '0.05');
  assert.equal(row.Pattern_area, 'ridge');
  assert.equal(row.Pattern_areaCm2, '10');
  assert.equal(row.Pattern_count, '1');
  assert.equal(row.Pattern_densityPer100Cm2, '10');
  assert.equal(row.Pattern_reviewed_count, '0');
  assert.equal(row.Pattern_bandCount, '');
  assert.equal(row.Pattern_aggregationRatio, '');
  assert.match(statisticsHTML(state), /Ridges only/);
  const fissures = buildCsvString({ ...state, pattern: null });
  assert.deepEqual(parseCsv(fissures)[0], CSV_HEADERS);
  const files = [patternOnly, fissures, buildCsvString(state)].map(text => ({ text }));
  for (const pair of [files, files.slice().reverse()]) {
    const { csvString } = mergeCsvTexts(pair);
    const [names, ...records] = parseCsv(csvString);
    assert.equal(names.length, new Set(names).size);
    assert.equal(records.length, 3);
    const patternCol = names.indexOf('Pattern_area');
    const ridgeCol = names.indexOf('Ridge_Area_cm2');
    assert.equal(records[1][patternCol], '');
    assert.equal(records.find(record => record[patternCol] === 'whole')[ridgeCol], '');
    assert.equal(records.find(record => record[patternCol] === 'ridge')[ridgeCol], '10');
  }
  assert.throws(() => mergeCsvTexts([...files, {text:'Pattern_area,ID\nwhole,1'}]), /fields differ/);
});

test('changing the counting inset or trunk tilt remeasures the original objects', () => {
  const state = fixture();
  const before = patternResults(state);
  assert.equal(before, patternResults(state));
  const pattern = { ...state.pattern, settings: { ...state.pattern.settings, axisDeg: 90, marginMm: 6 } };
  const after = patternResults({ ...state, pattern });
  assert.equal(before.summary.count, 2);
  assert.equal(after.summary.count, 1);
  assert.equal(after.summary.axialPct, 100);
  assert.equal(after.entries[0].inside, false);
  assert.equal(after.entries[2].inside, true);
  assert.equal(after.entries[2].areaMm2, before.entries[2].areaMm2);
  assert.equal(patternResults({ ...state, pxPerCm: 10 }).entries[2].areaMm2, 200);
});

// Keep PNG encoding out of this test while exercising the actual ZIP and JSON codecs.
const codecs = {
  outputType: 'uint8array',
  encodeImage: image => new Uint8Array(image.data),
  decodeImage: bytes => ({ imageData: { ...frame, data: new Uint8ClampedArray(bytes) } }),
};

test('a pattern-only .bark preserves edited and proposed labels and ignores untrusted cached totals', async () => {
  const state = fixture();
  const feature = state.pattern.objects[2];
  Object.assign(feature, { status: 'accepted', kind: 'other', shapeOverride: 'ellipse' });
  const expected = structuredClone(state.pattern);
  state.pattern.summary = { count: 1000 };
  state.pattern.settings.extra = 'stale';
  feature.areaMm2 = 9999;
  const restored = await loadBarkSession(await createBarkArchive(state, codecs), codecs);
  assert.equal(restored.analysis.status, 'not_run');
  assert.equal(restored.rectification.locked, true);
  assert.deepEqual(restored.pattern, expected);
  assert.deepEqual(restored.patternLayers, state.patternLayers);
  const entry = patternResults(restored).entries[2];
  assert.equal(entry.object.shapeOverride, 'ellipse');
  assert.equal(entry.shape, 'diamond');
  assert.equal(entry.object.proposal.kind, 'lenticel');
  assert.equal(entry.object.kind, 'other');
  assert.equal(entry.areaMm2, 50);
  assert.equal(rows(restored)[0].Pattern_count, '2');
  assert.equal(rows(restored)[0].Pattern_ellipseCount, '1');
  const previous = await createBarkArchive({ ...state, pattern: null }, codecs);
  const legacy = await loadBarkSession(previous, codecs);
  assert.equal(legacy.pattern, null);
  assert.deepEqual(legacy.patternLayers, defaultLayers);
});

test('one archive keeps fissure masks and depth measurements alongside pattern objects', async () => {
  const state = fixture();
  const data = new Uint8Array(frame.width * frame.height);
  data.fill(255, 400, 450);
  state.analysis = { fissureMask: { ...frame, data }, fissureDepths: { 1: 0.4 } };
  const archive = await createBarkArchive(state, { ...codecs, encodeMask: mask => mask.data });
  const restored = await decodeBarkArchive(archive, { ...codecs, decodeMask: data => ({ ...frame, data }) });
  assert.deepEqual(restored.analysis.fissureMask, state.analysis.fissureMask);
  assert.deepEqual(restored.analysis.fissureDepths, state.analysis.fissureDepths);
  assert.deepEqual(restored.pattern, state.pattern);
  assert.deepEqual(patternResults(restored).summary, patternResults(state).summary);
});

test('session import rejects invalid IDs, scales, settings, outlines and detector provenance', async () => {
  const state = fixture();
  const restore = saved => restorePatterns(saved, 100, 80, 20);
  const p = state.pattern;
  for (const changes of [{ version: -1 }, { nextId: 3 }, { objects: [p.objects[0], p.objects[0]] },
    { settings: { ...p.settings, marginMm: 20 } }, { settings: { ...p.settings, minMm: p.settings.maxMm } },
    { run: { ...p.run, examples: [0] } }, { objects: Array(MAX_OBJECTS + 1).fill(manual) }]) {
    assert.throws(() => restore({ ...p, ...changes }), /Invalid/);
  }
  for (const changes of [{ score: -0.5 }, { proposal: null }, { status: 'unchecked' }, { shapeOverride: 'triangle' },
    { points: [[1, 2], [3, 4]] }, { points: [[101, 2]] }, { points: [[0, Infinity]] },
    { points: [[1, 1], [6, 6], [1, 6], [8, 1]] }, { points: Array(MAX_VERTICES + 1).fill([1, 1]) }]) {
    assert.throws(() => restore({ ...p, objects: [{ ...p.objects[2], ...changes }] }), /Invalid/);
  }
  const uncalibrated = await createBarkArchive({ ...state, pxPerCm: null }, codecs);
  await assert.rejects(loadBarkSession(uncalibrated, codecs), /calibration/);
});
