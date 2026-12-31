import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import JSZip from 'jszip';
import rawCv from '@techstark/opencv-js';
import { waitForOpenCV } from '../src/algorithms/opencvLoader.js';
import { analyzePicture, snapshotRun, runGuard } from '../src/algorithms/analyzePicture.js';
import { loadBarkSession, buildSessionJson, createBarkArchive } from '../src/io/session.js';
import { buildCsvString, parseCsv, CSV_HEADERS, mergeCsvTexts } from '../src/io/csv.js';
import { runV53, lowContrast } from '../js/v53/analysis.js';
import { linkColour } from '../js/v53/colour.js';
import { orientation, edgeLength } from '../js/v53/network.js';
import { withDepths } from '../js/v53/depth.js';
import { resultRow } from '../js/v53/result.js';
import { topAreaMask } from '../js/algorithms/area_rules.js';
import { formatStats53 } from '../src/ui/stats53.js';

const { cv } = await waitForOpenCV(rawCv);
const pipeline = (image, params) => runV53(cv, image, params);
const fixture = (file) => readFileSync(new URL('./v53/' + file, import.meta.url));
const close = (x, y, label = '') =>
  assert.ok(
    Number.isFinite(x) && Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(y)),
    label + ' ' + x + ' vs ' + y,
  );

// Node has no canvas. These fixtures use only non-interlaced, 8-bit RGB or grayscale PNG.
function png(bytes) {
  const b = Buffer.from(bytes),
    width = b.readUInt32BE(16),
    height = b.readUInt32BE(20);
  assert.equal(b[24], 8);
  assert.equal(b[28], 0);
  assert.ok([0, 2].includes(b[25]));
  const channels = b[25] === 0 ? 1 : 3,
    stride = width * channels;
  const chunks = [];
  for (let i = 8; i < b.length; ) {
    const n = b.readUInt32BE(i);
    if (b.toString('ascii', i + 4, i + 8) === 'IDAT') chunks.push(b.subarray(i + 8, i + 8 + n));
    i += n + 12;
  }
  const bytesIn = inflateSync(Buffer.concat(chunks));
  const pixels = new Uint8Array(stride * height);
  let offset = 0;
  for (let y = 0; y < height; y++) {
    const type = bytesIn[offset++];
    assert.ok(type <= 4);
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x;
      const left = x < channels ? 0 : pixels[i - channels],
        up = pixels[i - stride] || 0;
      const corner = x < channels ? 0 : pixels[i - stride - channels] || 0;
      const a = Math.abs(up - corner),
        c = Math.abs(left + up - 2 * corner),
        d = Math.abs(left - corner);
      const paeth = a <= d && a <= c ? left : d <= c ? up : corner;
      pixels[i] = bytesIn[offset++] + [0, left, up, (left + up) >> 1, paeth][type];
    }
  }
  if (channels === 1) return { width, height, data: pixels };
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let i = 0; i < width * height; i++) data.set(pixels.subarray(i * 3, i * 3 + 3), 4 * i);
  return { width, height, data };
}
const codecs = { decodeImage: (bytes) => ({ imageData: png(bytes) }), decodeMask: png, pipeline };
const load = (name) => loadBarkSession(fixture(name + '.bark'), codecs);
const images = ['grid', 'crosswise', 'shaded', 'edge', 'zero', 'uniform', 'saturated'];
for (const name of ['geometry', 'legacy', ...images]) {
  test('v53 fixed geometry, Python CSV and session summary — ' + name, async () => {
    const state = await load(name),
      a = state.analysis;
    const [header, row] = parseCsv(fixture(name + '.csv').toString());
    const [actual, values] = parseCsv(buildCsvString(state));
    // Preserve all 70 fields in historical sessions, while omitting three
    // obsolete quantiles from new single-record CSVs.
    const expected = header.map(key => key === 'Min_Spine_cm' ? 'Min_Line_Length_cm' : key);
    assert.deepEqual(actual, expected.filter(key => !/Median|IQR/.test(key)));
    assert.equal(values.length, 67);
    const summary = buildSessionJson(state, state.imageData.width, state.imageData.height).summary;
    assert.deepEqual(summary, resultRow(a));
    expected.forEach((field, i) => {
      const col = actual.indexOf(field);
      const exported = col < 0 ? summary[field] ?? '' : values[col];
      if (field === 'Analyzer_Version') {
        assert.equal(exported, '1.0');
        return;
      }
      if (
        typeof summary[field] === 'number' &&
        row[i] !== '' &&
        !/Count$|^Total_Fissures$|^[VX]_Index(_Fissure|_Ridge)?$/.test(field)
      ) {
        assert.notEqual(exported, '', field);
        close(+exported, +row[i], field);
      } else assert.equal(exported, row[i], field);
    });
    const archive = await JSZip.loadAsync(fixture(name + '.bark'));
    const session = JSON.parse(await archive.file('session.json').async('string'));
    for (const cls of ['fissure', 'ridge', 'side']) {
      const entry = archive.file(cls + '_mask.png');
      if (entry) assert.deepEqual(a[cls + 'Mask'].data, png(await entry.async('uint8array')).data);
    }
    assert.deepEqual(a.fissureBottomPts, session.fissure_spine_pts);
    assert.deepEqual(a.ridgeTopPtsList, session.ridge_spine_pts);
    if (name === 'legacy') {
      assert.equal(a.verifyAspect, true);
      assert.equal(a.fissureDepthRecords.length, 1);
      assert.notEqual(a.rugosityIndex, 999);
    }
  });
}
for (const name of images) {
  test('v53 fresh detection — ' + name, async () => {
    const state = await load(name),
      expected = state.analysis;
    const before = state.imageData.data.slice();
    const actual = await analyzePicture(state, pipeline);
    assert.deepEqual(before, state.imageData.data);
    assert.equal(actual.status, expected.status);
    assert.equal(actual.fissureMetrics.length, expected.fissureMetrics.length);
    for (const key of ['vIndexFissure', 'xIndexFissure', 'vIndexRidge', 'xIndexRidge'])
      assert.equal(actual[key], expected[key], key);
    if (!expected.network) return;
    assert.equal(actual.network.pattern, expected.network.pattern);
    for (const key of ['ridgeMask', 'sideMask', 'fissureMask']) {
      const mask = actual[key].data,
        saved = expected[key].data;
      let union = 0,
        diff = 0;
      for (let i = 0; i < mask.length; i++) {
        if (mask[i] || saved[i]) union++;
        if (mask[i] !== saved[i]) diff++;
      }
      assert.ok(diff <= 0.05 * union, key + ' ' + diff + '/' + union);
      if (key === 'fissureMask') assert.equal(diff, 0);
    }
    const row = resultRow(actual);
    close(row.Ridge_Coverage_pct + row.Side_Coverage_pct + row.Fissure_Coverage_pct, 100);
  });
}

test('axial orientation handles reversal, wrap, weights and undefined dispersion', () => {
  const axes = (...degrees) =>
    orientation(degrees.map((angle) => ({ angle: (angle * Math.PI) / 180, weight: 1 })));
  assert.deepEqual(axes(90, -90), { sigma: 0, pattern: 'Longitudinal', vertical: 100 });
  assert.deepEqual(axes(0, 90), { sigma: null, pattern: 'Tessellated', vertical: 50 });
  assert.equal(axes(45, 135).pattern, 'Irregular');
  assert.equal(axes(45, 135).vertical, 100);
  close(axes(1, 179).sigma, 1.00010157);
  close(axes(0, 0, 0, 90).sigma, 33.73031252);
  assert.deepEqual(axes(), { sigma: null, pattern: null, vertical: null });
});

test('overlapping readings integrate once, survive duplication and keep increasing IDs', async () => {
  const { analysis: a } = await load('geometry');
  close(a.measuredLength, 2.5);
  close(a.rugosityIndex, 1 + 1 / 9);
  close(a.depthToWidthRatio, 2);
  close(a.volumeDensity, 0.1 / 9);
  const [first, second] = a.fissureDepthRecords;
  const duplicate = withDepths(a, [first, second, first]);
  close(duplicate.volume, a.volume);
  close(duplicate.rugosityIndex, a.rugosityIndex);
  const deleted = withDepths(duplicate, [second]);
  const added = withDepths(deleted, [second, { ...first, id: null, depth_cm: 0.6, depth_mm: 6 }]);
  assert.deepEqual(
    added.fissureDepthRecords.map((r) => r.id),
    [second.id, duplicate.nextDepthId],
  );
  close(resultRow(added).Fissure_Depth_SD_cm, 0.1);
  close(added.volume, 0.125);
  assert.equal(resultRow(deleted).Fissure_Depth_SD_cm, null);
  assert.equal(withDepths(deleted, []).volume, null);
  const noSides = withDepths({ ...a, network: { ...a.network, side: 0 } }, [first]);
  assert.equal(noSides.rugosityIndex, null);
  close(noSides.depthToWidthRatio, 2);
  const invalid = withDepths(a, [
    { ...first, fid: 42 },
    { ...first, click_pt: null },
    { ...first, depth_cm: 0 },
    {
      ...first,
      sub_seg: [
        [150, 0],
        [150, 299],
      ],
    },
  ]);
  assert.equal(invalid.excludedDepthRecords.length, 4);
  assert.equal(invalid.measuredLength, 0);
  assert.equal(invalid.volume, null);
});

test('panel has one ecological section in order with units and no extra quantiles', async () => {
  const a = (await load('geometry')).analysis;
  const text = formatStats53(a);
  const sections = text.split('<h4>ECOLOGICAL INDICES</h4>');
  assert.equal(sections.length, 2);
  assert.match(sections[0], /^<h3>4\/a. Fissure analysis<\/h3>/);
  assert.doesNotMatch(text, /pattern-totals/);
  const r = resultRow(a);
  for (const [key, number] of [
    ['Count', r.Total_Fissures],
    ['Density', r.Fissure_Count_per_m2.toFixed(2) + ' /m²'],
    ['Cover', r.Fissure_Coverage_pct.toFixed(2) + '%'],
  ]) assert.ok(sections[0].includes(`<dt>${key}</dt><dd>${number}</dd>`));
  assert.match(sections[0], /<h4>QUADRAT<\/h4>/);
  assert.match(sections[0], /<h4>FISSURES<\/h4>/);
  assert.doesNotMatch(sections[1], /<h4>/);
  const lines = [...sections[1].matchAll(/<dt>([^<]+)<\/dt><dd>([^<]+)<\/dd>/g)]
    .map(([, key, value]) => key + '  ' + value);
  assert.equal(lines.length, 9);
  [
    'Rugosity Index (RI)  1.11111',
    'Orientation vector (σ)  0.00°',
    'Depth/Width ratio (D/W)  2.0000',
    'Fissure pattern  Longitudinal',
    'Fissure edge density  0.6667 cm/cm²',
    'Fissure branching intensity  0.000 /cm',
    'Ridge branching intensity  —',
    'Fissure volume density  0.011111 cm³/cm²',
    'Enclosed ridge patch density  0.00 /m²',
  ].forEach((line, i) => assert.equal(lines[i], line));
  assert.doesNotMatch(text, /P90|IQR|harmonic/);
  assert.equal(formatStats53({ status: 'not_run' }), null);
  const copy = { ...a, snapshot: { ...a.snapshot, filename: 'A & B.png',
    metadata: { ...a.snapshot.metadata, comment: '<img src=x>' } } };
  const rendered = formatStats53(copy);
  assert.ok(rendered.includes('A &amp; B.png'));
  assert.ok(rendered.includes('&lt;img src=x&gt;'));
  assert.ok(!rendered.includes('<img'));
});

test('quality states leave conditional values blank and reject inconsistent geometry', async () => {
  const state = await load('geometry');
  const stored = { ...state.analysis, ridgeMask: state.analysis.fissureMask };
  const analysis = pipeline(state.imageData, { ...snapshotRun(state), stored });
  assert.equal(analysis.status, 'incomplete');
  assert.equal(analysis.excludedDepthRecords.length, 2);
  assert.equal(analysis.widthMap, undefined);
  assert.deepEqual(parseCsv(buildCsvString({ ...state, analysis }))[1].slice(19), Array(48).fill(''));
  assert.throws(() => buildCsvString({ analysis: { status: 'not_run' } }));
  const zero = resultRow((await load('zero')).analysis);
  assert.equal(zero.Total_Fissures, 0);
  assert.equal(zero.Mean_Fissure_Width_cm, null);
  const data = new Uint8ClampedArray(36);
  data[0] = 5;
  data[3] = 255;
  assert.ok(lowContrast({ width: 3, height: 3, data }));
  data[0] = 6;
  assert.ok(!lowContrast({ width: 3, height: 3, data }));
  assert.ok(lowContrast({ width: 2, height: 4, data }));
});

test('tie budgets use eligible pixels, diagonal colour linking and frame edge length', () => {
  assert.deepEqual([...topAreaMask(new Float32Array(6), 3, null, true)], [1, 1, 1, 0, 0, 0]);
  assert.deepEqual([...topAreaMask([5, 4, 4, 6], 2, [0, 1, 1, 1], true)], [0, 1, 0, 1]);
  close(edgeLength([255, 0, 255, 0], 2), 2);
  close(edgeLength([255, 255, 255, 255], 2), 0);
  const seed = cv.Mat.zeros(40, 40, cv.CV_8U);
  for (let i = 8; i < 32; i++) if (i !== 20) seed.data[i * 40 + i] = 255;
  const linked = linkColour(cv, seed, 60, Math.round);
  try {
    assert.equal(linked.data[20 * 40 + 20], 255);
  } finally {
    seed.delete();
    linked.delete();
  }
});

test('failed rerun and live edits preserve the snapshot, superseded runs cannot commit', async () => {
  const state = await load('geometry'),
    before = buildCsvString(state);
  const begin = runGuard(),
    old = begin(state),
    current = begin(state);
  assert.ok(!old(state) && current(state));
  assert.ok(!current({ ...state, imageData: {} }));
  assert.ok(!current({ ...state, pxPerCm: 20 }));
  const params = snapshotRun(state);
  state.params.kernelCm = 1;
  state.fissureTone = 'Dark';
  state.metadata.species = 'Edited';
  assert.equal(params.snapshot.metadata.species, 'Tölgy');
  assert.equal(params.kernelCm, 0.05);
  await assert.rejects(
    analyzePicture(state, () => {
      throw Error('worker failure');
    }),
    /worker failure/,
  );
  assert.equal(buildCsvString(state), before);
  for (const pxPerCm of [null, -1, 0, Infinity, NaN]) assert.throws(() => snapshotRun({ ...state, pxPerCm }));
  assert.throws(() => mergeCsvTexts([{ name: 'duplicate', text: 'id,id\n1,2' }]));
  assert.throws(() => mergeCsvTexts([{ name: 'short', text: 'id,value\n1' }]));
  assert.equal(CSV_HEADERS.length, 67);
});

test('original Python v50 sample retains source tag and stored lines', async () => {
  const bytes = readFileSync(new URL('./golden_pipeline/python_v50_sample.bark', import.meta.url));
  const { analysis: a } = await loadBarkSession(bytes, codecs);
  const zip = await JSZip.loadAsync(bytes);
  const saved = JSON.parse(await zip.file('session.json').async('string'));
  assert.equal(a.status, 'ok');
  assert.equal(a.sourceVersion, 'legacy (file tag 32.0)');
  assert.deepEqual(a.fissureBottomPts, saved.fissure_spine_pts);
  assert.deepEqual(a.ridgeTopPtsList, saved.ridge_spine_pts);
});

test('damaged V/X drawing data fails before a session can replace the active picture', async () => {
  const zip = await JSZip.loadAsync(fixture('grid.bark'));
  const session = JSON.parse(await zip.file('session.json').async('string'));
  const junction = session.vx_records[0];
  for (const patch of [{ points: [] }, { arms: null }, { arms: [[[10, null]]] }, { cls: null }]) {
    const records = [{ ...junction, ...patch }, ...session.vx_records.slice(1)];
    zip.file('session.json', JSON.stringify({ ...session, vx_records: records, show_vx: true }));
    const archive = await zip.generateAsync({ type: 'uint8array' });
    await assert.rejects(loadBarkSession(archive, codecs), /V\/X/);
  }
  // Old archives may have totals but no geometry for displaying the junctions.
  delete session.vx_records;
  zip.file('session.json', JSON.stringify(session));
  const restored = await loadBarkSession(await zip.generateAsync({ type: 'uint8array' }), codecs);
  assert.deepEqual(restored.analysis.vxRecords, []);
  assert.equal(restored.analysis.xIndex, session.x_index);
});

test('batch and single use the same CSV and distinguish QC from failed saves', async () => {
  const { Batch } = await import('../src/io/batch.js');
  const input = await load('crosswise');
  const single = await analyzePicture(input, pipeline);
  const saved = {};
  const files = ['crosswise.png', 'uniform.png', 'zero.png'].map((name) => ({ name }));
  const batch = new Batch(files, 10, {
    save(name, state) {
      if (name === 'zero') throw Error('disk');
      saved[name] = buildCsvString(state);
    },
  });
  await batch.run('Reddish-brown', {
    load: (file) => load(file.name.split('.')[0]),
    analyze: async (state) => ({ ...state, analysis: await analyzePicture(state, pipeline) }),
    update() {},
    release() {},
  });
  assert.equal(saved.crosswise, buildCsvString({ ...input, analysis: single }));
  assert.deepEqual(batch.flagged, [{ name: 'uniform.png', status: 'low_contrast' }]);
  assert.deepEqual(batch.failed, [{ name: 'zero.png', reason: 'disk' }]);
  assert.equal(batch.progress.saved, 2);
});

test('CSV merge realigns fields and preserves quoted newlines without a phantom final row', () => {
  const text = 'id,comment\r\n1,"a,b\nc"\r\n';
  const merged = mergeCsvTexts([
    { name: 'one', text },
    { name: 'two', text: 'comment,id\n"",2\n' },
  ]);
  assert.deepEqual(parseCsv(merged.csvString), [
    ['id', 'comment'],
    ['1', 'a,b\nc'],
    ['2', ''],
  ]);
  for (const broken of ['"a"b', 'a"b"', '"a']) assert.throws(() => parseCsv(broken));
});

test('completed run settings agree in Statistics, CSV and reopened .bark despite live slider edits', async () => {
  const zip = await JSZip.loadAsync(fixture('geometry.bark'));
  const session = JSON.parse(await zip.file('session.json').async('string'));
  Object.assign(session, { slider_kernel: 0.08, slider_area: 0.21, slider_width: 0.09 });
  zip.file('session.json', JSON.stringify(session));
  const state = await loadBarkSession(await zip.generateAsync({ type: 'uint8array' }), codecs);
  Object.assign(state.params, { kernelCm: 1, minAreaCm2: 2, minLineLengthCm: 3 });
  const a = state.analysis;
  const maskFiles = new Map([
    [a.fissureMask, 'fissure_mask.png'], [a.ridgeMask, 'ridge_mask.png'], [a.sideMask, 'side_mask.png'],
  ]);
  const saved = await createBarkArchive(state, {
    outputType: 'uint8array',
    encodeImage: () => zip.file('image.png').async('uint8array'),
    encodeMask: mask => zip.file(maskFiles.get(mask)).async('uint8array'),
  });
  const restored = await loadBarkSession(saved, codecs);
  const [header, values] = parseCsv(buildCsvString(state));
  const table = formatStats53(a);
  for (const [field, param, label, value] of [
    ['Kernel_cm', 'kernelCm', 'Structuring kernel (cm)', 0.08],
    ['Min_Area_cm2', 'minAreaCm2', 'Minimum fissure area (cm²)', 0.21],
    ['Min_Line_Length_cm', 'minLineLengthCm', 'Minimum line length (cm)', 0.09],
  ]) {
    assert.ok(table.includes(`<dt>${label}</dt><dd>${value}</dd>`));
    assert.equal(+values[header.indexOf(field)], value);
    assert.equal(restored.params[param], value);
    assert.equal(restored.analysis.paramsUsed[param], value);
  }
});

test('new analyses use release 1.0 and CSV merger understands the historical line length header', async () => {
  const state = await load('geometry');
  const analysis = await analyzePicture(state, pipeline);
  const fresh = {...state, analysis};
  const json = buildSessionJson(fresh, state.imageData.width, state.imageData.height);
  assert.equal(json.version, '1.0');
  assert.equal(json.analysis_version, '1.0');
  assert.equal(json.source_version, '1.0');
  assert.equal(json.summary.Analyzer_Version, '1.0');
  assert.equal(json.summary.Segmentation_Version, '1.0-r2');
  assert.equal(json.method.revision, '1.0-r2');
  assert.equal(json.method.random_seed, 0);
  const prior = fixture('geometry.csv').toString();
  const current = buildCsvString(fresh);
  for (const pair of [[prior, current], [current, prior]]) {
    const { csvString } = mergeCsvTexts(pair.map((text, i) => ({name: i + '.csv', text})));
    const [names, first, second] = parseCsv(csvString);
    assert.deepEqual(names, parseCsv(prior)[0].map(k => k === 'Min_Spine_cm' ? 'Min_Line_Length_cm' : k));
    const median = names.indexOf('Median_Fissure_Width_cm');
    assert.equal((pair[0] === prior ? first : second)[median], parseCsv(prior)[1][median]);
    assert.equal((pair[0] === current ? first : second)[median], '');
    assert.ok(names.includes('Min_Line_Length_cm'));
    assert.equal(first.length, second.length);
    assert.equal(first[names.indexOf('Analyzer_Version')], parseCsv(pair[0])[1][names.indexOf('Analyzer_Version')]);
  }
});

test('stored results reject ambiguous classes, repeated IDs and contradictory counts', async () => {
  async function change(edit) {
    const zip = await JSZip.loadAsync(fixture('geometry.bark'));
    const record = JSON.parse(await zip.file('session.json').async('string'));
    edit(record, zip);
    zip.file('session.json', JSON.stringify(record));
    return loadBarkSession(await zip.generateAsync({type:'uint8array'}), codecs);
  }
  for (const edit of [
    (s,zip) => { zip.remove('side_mask.png'); zip.remove('ridge_mask.png'); },
    s => s.fissure_metrics.push(s.fissure_metrics[0]),
    s => { s.v_index = 5; },
  ]) {
    const {analysis} = await change(edit);
    assert.equal(analysis.status,'incomplete');
    assert.equal(analysis.excludedDepthRecords.length,2);
  }
  await assert.rejects(change(s => { delete s.current_pxcm; }), /calibration/);
  const {analysis} = await change((s,zip) => zip.remove('skeleton.png'));
  assert.ok(analysis.fissureSkeleton.derived);
  assert.ok(analysis.fissureSkeleton.data.some(Boolean));
  const [record] = analysis.fissureDepthRecords;
  const changed = withDepths(analysis, [{...record, depth_mm:record.depth_mm + 1}]);
  assert.equal(changed.fissureDepthRecords.length,0);
  assert.match(changed.excludedDepthRecords[0].reason,/Inconsistent depth/);
});

test('each new analysis resets the seed and supplies both OpenCV stopping flags', async () => {
  const state = await load('geometry');
  const adapter = Object.create(cv);
  const seeds = [], counts = new Set();
  adapter.setRNGSeed = seed => { seeds.push(seed); cv.setRNGSeed(seed); };
  adapter.kmeans = (...args) => {
    counts.add(args[1]);
    assert.equal(args[3].type, cv.TermCriteria_EPS | cv.TermCriteria_MAX_ITER);
    return cv.kmeans(...args);
  };
  const run = () => runV53(adapter,state.imageData,{
    ...snapshotRun(state),analyzeSides:true,fissureTone:'Mixed (Dark & Reddish-brown)',
  });
  const a = run();
  cv.setRNGSeed(123);
  const b = run();
  assert.deepEqual(seeds,[0,0]);
  assert.deepEqual(counts,new Set([2,4]));
  assert.deepEqual(a.fissureMask,b.fissureMask);
  assert.deepEqual(a.sideMask,b.sideMask);
  assert.deepEqual(resultRow(a),resultRow(b));
});
