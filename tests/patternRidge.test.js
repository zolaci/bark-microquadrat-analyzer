import test from 'node:test';
import assert from 'node:assert/strict';
import { inSamplingMask, areaAvailable, samplingPixels } from '../src/pattern/area.js';
import { detectPatterns } from '../src/pattern/detect.js';
import { appendObjects, defaultSettings, newPattern, restorePatterns } from '../src/pattern/model.js';
import { patternResults, patternSummaries } from '../src/pattern/results.js';
import { measureObject, summarizePatterns } from '../src/pattern/metrics.js';
import { createBarkArchive, decodeBarkArchive, loadBarkSession } from '../src/io/session.js';

const settings = { ...defaultSettings, area: 'ridge' };
function mask(width, height, include) {
  const data = Uint8Array.from({ length: width*height }, (_, i) =>
    include(i % width, Math.floor(i / width)) ? 255 : 0);
  return { width, height, data };
}

function photo(width, height, colour) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    data.set([...colour(x,y), 255], 4*(y*width + x));
  }
  return { data, width, height };
}

function mark(points, status = 'accepted') {
  return { points, status, source: 'manual', kind: 'lenticel' };
}
function box(x, y, w, h) {
  return mark([[x,y],[x+w,y],[x+w,y+h],[x,y+h]]);
}

test('ridge density and spacing use eligible centres and the inset intersection only', () => {
  const ridge = mask(100, 100, x => x < 50);
  const items = [mark([[20, 40]]), mark([[40, 40]]), mark([[5, 40]]),
    mark([[72, 75]]), mark([[21, 40]], 'rejected')];
  const m = summarizePatterns(items, 100, 100, 10, 0, 10, ridge);
  assert.equal(m.areaCm2, 32);
  assert.equal(m.count, 2);
  assert.equal(m.lenticelDensityPer100Cm2, 6.25);
  assert.equal(m.densityPerM2, 625);
  assert.equal(m.nearestNeighborMm, 20);
  assert.equal(m.coveragePct, null);
  assert.equal(m.aggregationRatio, null);
  assert.equal(m.bandCount, null);
  assert.equal(inSamplingMask(ridge, 49.99, 50), true);
  assert.equal(inSamplingMask(ridge, 50, 50), false);
  assert.equal(samplingPixels(ridge, .5), 50 * 99);
  assert.equal(samplingPixels(ridge, .6), 49 * 98);
});

test('coverage counts the union on ridges, including holes, overlaps and incomplete outlines', () => {
  const ridge = mask(40, 40, (x, y) => x < 25 && !(x >= 5 && x < 7 && y >= 5 && y < 7));
  const records = [box(4,4,10,10), box(8,4,10,10), box(20,4,8,10), box(28,26,4,6)];
  const m = summarizePatterns(records, 40, 40, 10, 0, 0, ridge);
  assert.equal(m.areaCm2, 9.96);
  assert.equal(m.count, 3);
  assert.equal(m.edgeCount, 2);
  assert.equal(m.outlinedCount, 1);
  assert.equal(m.meanAreaMm2, 100);
  assert.equal(m.coveragePct, 100 * (14*10 - 4 + 5*10) / 996);
  const whole = summarizePatterns(records, 40, 40, 10);
  assert.equal(whole.count, 4);
  assert.equal(whole.areaCm2, 16);
});

test('ridge-only contrast never reads pixels outside the classified area', () => {
  const ridge = mask(400, 200, x => x < 200);
  const sample = outside => photo(400, 200, (x, y) => {
    const v = ((x%200-100)/24)**2 + ((y-100)/10)**2 <= 1 ? 60 : 160;
    return outside && x >= 200 ? [255, x%2 ? 0 : 240, 0] : [v,v,v];
  });
  const image = sample(false);
  const original = image.data.slice();
  assert.equal(detectPatterns(image, 100, {}).objects.length, 2);
  const result = detectPatterns(image, 100, settings, [], undefined, ridge);
  assert.equal(result.objects.length, 1);
  assert.ok(inSamplingMask(ridge, ...measureObject(result.objects[0].points, 100).center));
  assert.deepEqual(result, detectPatterns(sample(true), 100, settings, [], undefined, ridge));
  assert.deepEqual(image.data, original);
  assert.throws(() => detectPatterns(image, 100, settings), /ridge/);
  assert.throws(() => detectPatterns(image, 100, settings, [], undefined, { ...ridge, height: 199 }), /ridge/);
});

test('colour and texture methods restrict grouping, scoring and proposals to ridges', () => {
  const ridge = mask(360, 360, x => x < 180);
  const sample = outside => photo(360, 360, (x, y) => {
    const v = (x+y)%2 ? 130 : 148;
    if (outside && x >= 180) return [30, 65, 15];
    return ((x%60 - 30)/7)**2 + ((y%60 - 30)/18)**2 <= 1 ? [v+18, v-9, v] : [v,v,v];
  });
  const result = detectPatterns(sample(false), 36, settings, [], undefined, ridge);
  assert.equal(result.method, 'warm');
  assert.equal(result.objects.length, 18);
  assert.deepEqual(result, detectPatterns(sample(true), 36, settings, [], undefined, ridge));
  // One strip is interrupted by a narrow fissure. The two sides of the gap
  // must not be joined simply because they are aligned.
  const interrupted = mask(600, 600, x => x < 298 || x >= 302);
  const strips = photo(600, 600, (x, y) => {
    const v = (x+y)%2 ? 128 : 150;
    const bar = Math.abs(y%150-75) < 11 && x > 155 && x < 445;
    const a = v - (bar && x%9 < 6 ? 86 : 0);
    return [a,a,a];
  });
  const found = detectPatterns(strips, 60, settings, [], undefined, interrupted);
  assert.equal(found.method, 'strips');
  assert.equal(found.objects.length, 8);
  assert.ok(found.objects.every(({points}) => points.every(([x]) => x <= 298) || points.every(([x]) => x >= 302)));
});

test('ridge results retain their reference mask through .bark, and reject stale or absent masks', async () => {
  const imageInfo = { width: 40, height: 40, filename: 'ridge.png' };
  const ridgeMask = mask(40, 40, x => x < 20);
  const pattern = appendObjects(newPattern(settings), [box(4,5,4,10), mark([[15,15]], 'pending')]);
  const state = {
    imageInfo, pxPerCm: 10, pattern, rectification: { locked: true },
    imageData: photo(40,40, () => [130,140,110]),
    analysis: { ridgeMask, fissureMask: mask(40,40, x => x >= 20) },
  };
  const codecs = {
    outputType: 'uint8array',
    encodeImage: image => new Uint8Array(image.data), encodeMask: mask => mask.data,
    decodeImage: data => ({ imageData: { width: 40, height: 40, data } }),
    decodeMask: data => ({ width: 40, height: 40, data }),
  };
  assert.equal(areaAvailable(state), true);
  assert.equal(areaAvailable({ ...state, analysis: {} }), false);
  const before = patternSummaries(state);
  assert.equal(before.reviewed.areaCm2, 8);
  assert.equal(before.reviewed.count, 1);
  assert.equal(before.inclusive.count, 2);
  const archive = await createBarkArchive(state, codecs);
  const restored = await decodeBarkArchive(archive, codecs);
  await assert.rejects(loadBarkSession(archive, {
    ...codecs, pipeline: async () => ({ status: 'incomplete', ridgeMask: null }),
  }), /selected 4.a mask/);
  assert.equal(restored.pattern.settings.area, 'ridge');
  assert.deepEqual(patternSummaries(restored), before);
  const other = { ...state, analysis: { ridgeMask: mask(40,40, x => x > 24) } };
  assert.equal(patternResults(other).summary.count, 0);
  assert.equal(patternResults(other).summary.areaCm2, 6);
  assert.equal(areaAvailable(other, {marginMm: 16}), false);
  assert.throws(() => restorePatterns(pattern, 40, 40, 10), /Invalid/);
  assert.throws(() => restorePatterns(pattern, 40, 40, 10, mask(40,40, () => false)), /Invalid/);
  assert.throws(() => restorePatterns(pattern, 40, 40, 10, mask(40,39, () => true)), /Invalid/);
  const old = newPattern(defaultSettings);
  delete old.settings.area;
  assert.equal(restorePatterns(old, 40, 40, 10).settings.area, 'whole');
});

test('a half-pixel inset uses the same boundary for counts, overlays and ridge area', () => {
  const imageInfo = {width:218, height:218};
  const analysis = {ridgeMask: mask(218,218,x => x < 100)};
  const pattern = appendObjects(newPattern({...settings, marginMm:25}), [
    mark([[54.5,90]]), mark([[54.49,90]]), mark([[72,163.5]]),
  ]);
  const state = {imageInfo, analysis, pxPerCm:21.8, pattern};
  const result = patternResults(state);
  assert.equal(result.margin, 54.5);
  assert.deepEqual(result.entries.map(e => e.inside), [true,false,false]);
  assert.equal(result.summary.count, 1);
  assert.equal(result.summary.areaCm2, 46 * 109 / 21.8**2);
  assert.equal(patternSummaries(state).reviewed.count, 1);
});

test('the inspector and summary agree on manual shape overrides and clipped outlines', () => {
  const imageInfo = {width:100, height:100};
  const initial = appendObjects(newPattern(settings), [box(10,20,16,10), box(40,20,16,10)]);
  const pattern = {...initial, objects: initial.objects.map(o => ({...o,shapeOverride:'ellipse'}))};
  const analysis = {ridgeMask:mask(100,100,x => x < 50)};
  const state = {imageInfo, analysis, pxPerCm:10, pattern};
  const {entries, summary} = patternResults(state);
  assert.deepEqual(entries.map(e=>e.reportedShape), ['ellipse','unknown']);
  assert.equal(summary.ellipseCount, 1);
  assert.equal(summary.unknownShapeCount, 1);
  const expanded = patternResults({...state, analysis:{ridgeMask:mask(100,100,x=>x<80)}});
  assert.equal(expanded.entries[1].reportedShape, 'ellipse');
  assert.equal(expanded.summary.ellipseCount, 2);
});
