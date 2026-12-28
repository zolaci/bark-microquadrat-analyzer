import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPatterns } from '../src/pattern/detect.js';
import { practiceImage } from '../src/pattern/practice.js';
import { summarizePatterns } from '../src/pattern/metrics.js';
import { measureObject } from '../src/pattern/geometry.js';
import { validOutline, MAX_OBJECTS } from '../src/pattern/model.js';

function image(width, height, shade) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      const delta = shade(x, y);
      data[i] = 134 + delta;
      data[i + 1] = 124 + delta;
      data[i + 2] = 111 + delta;
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

const sample = image(320, 220, (x, y) => {
  if (((x - 60) / 20) ** 2 + ((y - 60) / 7) ** 2 <= 1) return -65;
  if (Math.abs(x - 170) / 22 + Math.abs(y - 80) / 10 <= 1) return 75;
  if ((x - 235) ** 2 + (y - 120) ** 2 <= 121) return 60;
  if (x > 280 && x < 287 && y > 10 && y < 200) return -100;
  return 0;
});

test('practice sample reproduces the four rows, three shape classes and calibrated density', () => {
  const img = practiceImage();
  const { objects, truncated } = detectPatterns(img, 100);
  assert.equal(truncated, false);
  const m = summarizePatterns(objects, img.width, img.height, 100);
  assert.deepEqual([m.count, m.areaCm2, m.densityPer100Cm2, m.densityPerM2], [24, 80, 30, 3000]);
  assert.deepEqual([m.diamondCount, m.ellipseCount, m.roundCount, m.unknownShapePct], [8, 8, 8, 0]);
  assert.deepEqual([m.transversePct, m.axialPct, m.bandCount, m.bandMembershipPct], [50, 50, 4, 100]);
});

test('native contours recover an oval, a diamond and a round spot, excluding the long fissure', () => {
  const steps = [];
  const { objects, truncated } = detectPatterns(sample, 100, {}, [], p => steps.push(p));
  assert.equal(steps[0], 0);
  assert.equal(steps.at(-1), 100);
  assert.deepEqual(steps, [...steps].sort((a, b) => a - b));
  assert.equal(truncated, false);
  assert.equal(objects.length, 3);
  const expected = {
    ellipse: [60, 60, 4, 'lenticel'],
    diamond: [170, 80, 4.4, 'lenticel'],
    round: [235, 120, 2.2, 'knob'],
  };
  let previous = 1;
  for (const { points, score, kind } of objects) {
    assert.ok(validOutline(points, sample.width, sample.height) && points.length >= 3);
    assert.ok(score > 0 && score <= previous);
    previous = score;
    const { shape, center, lengthMm } = measureObject(points, 100);
    const [x, y, length, type] = expected[shape];
    assert.equal(kind, type);
    assert.ok(Math.hypot(center[0] - x, center[1] - y) < 1);
    assert.ok(Math.abs(lengthMm - length) < 0.2);
    delete expected[shape];
  }
  assert.deepEqual(expected, {});
});

test('elongated vertical diamonds survive the axial groove penalty', () => {
  const diamonds = image(700, 180, (x, y) => {
    const aspect = Math.floor(x / 100) + 1;
    return Math.abs(x % 100 - 50) * aspect + Math.abs(y - 90) <= 49 ? -60 : 0;
  });
  const axial = detectPatterns(diamonds, 140, {}).objects;
  assert.equal(axial.length, 7);
  const measures = axial.map(o => measureObject(o.points, 140));
  assert.equal(measures.filter(o => o.direction === 'axial' && o.shape === 'diamond').length, 6);
  assert.equal(detectPatterns(diamonds, 140, { axisDeg: 90 }).objects.length, axial.length);
});

test('contrast, target and calibration bound which suggestions are offered', () => {
  const search = (settings, scale = 100) => detectPatterns(sample, scale, settings).objects;
  assert.deepEqual(search({ tone: 'dark' }).map(o => o.kind), ['lenticel']);
  assert.equal(search({ tone: 'light' }).length, 2);
  assert.equal(search({ target: 'lenticel' }).length, 2);
  assert.equal(search({ target: 'knob' }).length, 1);
  assert.deepEqual(search({ target: 'other' }).map(o => o.kind), ['other', 'other', 'other']);
  assert.equal(search({ minMm: 3, maxMm: 5 }).length, 2);
  assert.equal(search({ minMm: 3, maxMm: 5 }, 200).length, 0);
});

test('positive and negative examples affect similar objects only when enabled, suppressing duplicates either way', () => {
  const repeated = image(240, 100, (x, y) => ((x % 80 - 40) / 15) ** 2 + ((y - 50) / 6) ** 2 <= 1 ? -70 : 0);
  const base = detectPatterns(repeated, 100, {}).objects;
  assert.equal(base.length, 3);
  const point = { points: [[40, 50]], status: 'accepted', kind: 'other' };
  const unmatched = { ...point, points: [[10, 10]], id: 8 };
  const enabledSearch = detectPatterns(repeated, 100, {}, [{ ...point, id: 3 }, unmatched]);
  assert.deepEqual(enabledSearch.examples, [3]);
  const enabled = enabledSearch.objects;
  assert.equal(enabled.length, 2);
  assert.ok(enabled.every(o => o.kind === 'other' && o.score > base[0].score));
  const negative = { ...base[1], status: 'rejected' };
  assert.equal(detectPatterns(repeated, 100, {}, [negative]).objects.length, 0);
  const off = detectPatterns(repeated, 100, { useExamples: false }, [point, negative]).objects;
  assert.deepEqual(off, [base[2]]);
});

test('higher sensitivity reveals a dim diamond while gradients and cropped objects stay excluded', () => {
  const dim = image(200, 150, (x, y) => Math.abs(x - 100) / 22 + Math.abs(y - 70) / 10 <= 1 ? -15 : 0);
  assert.equal(detectPatterns(dim, 100, { sensitivity: 10 }).objects.length, 0);
  assert.equal(detectPatterns(dim, 100, { sensitivity: 90 }).objects.length, 1);
  const background = image(190, 130, (x, y) => x / 2 - 60 - (x*x + (y - 45) ** 2 < 150 ? 50 : 0));
  assert.deepEqual(detectPatterns(background, 100, {}), { objects: [], truncated: false });
});

test('dense fields report truncation and invalid or oversized inputs fail before allocating work buffers', () => {
  const carpet = image(560, 420, (x, y) => (x % 14 - 7) ** 2 + (y % 14 - 7) ** 2 <= 9 ? -85 : 0);
  const dense = detectPatterns(carpet, 100, { minMm: 0.3, maxMm: 1.1 });
  assert.equal(dense.objects.length, MAX_OBJECTS);
  assert.equal(dense.truncated, true);
  assert.throws(() => detectPatterns(sample, 0, {}));
  assert.throws(() => detectPatterns(sample, 100, { minMm: -1 }));
  assert.throws(() => detectPatterns({ ...sample, data: [] }, 100, {}));
  assert.throws(() => detectPatterns({ width: 4000, height: 3300 }, 100, {}), /13 MP/);
});
