import test from 'node:test';
import assert from 'node:assert/strict';
import { findBands, measureObject, summarizePatterns } from '../src/pattern/metrics.js';

const close = (actual, expected, tolerance = 1e-8) =>
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    String(actual) + ' differs from ' + expected);
const feature = (points, kind = 'lenticel') => ({ points, kind, status: 'accepted' });
const point = (x, y) => feature([[x, y]]);
const box = (x, y, w, h) => feature([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
function shape(x, y, length, width, degrees = 0, n = 4) {
  const rad = degrees * Math.PI / 180;
  const c = Math.cos(rad), s = Math.sin(rad);
  return feature(Array.from({ length: n }, (_, i) => {
    const a = i * Math.PI * 2 / n, u = length * Math.cos(a) / 2, v = width * Math.sin(a) / 2;
    return [x + c * u - s * v, y + s * u + c * v];
  }));
}

test('interquartile ranges interpolate measurements and exclude centre-only observations', () => {
  const shapes = [10, 20, 30, 50].map((w, i) => box(10, i * 20 + 10, w, 5));
  const stats = summarizePatterns([...shapes, point(75, 35)], 100, 100, 10);
  close(stats.iqrLengthMm, 17.5);
  close(stats.iqrAreaMm2, 87.5);
  close(stats.iqrWidthMm, 0);
  assert.equal(stats.centerOnlyCount, 1);
  assert.equal(stats.unknownShapePct, 20);
  assert.equal(summarizePatterns([], 100, 100, 10).iqrLengthMm, null);
});

test('rotated diamond and ellipse have equal spans but different contour fits and area', () => {
  for (const degrees of [0, 20, 45, 70, 90, 178]) {
    const d = measureObject(shape(14000, 540, 90, 30, degrees).points, 100);
    const e = measureObject(shape(14000, 540, 90, 30, degrees, 64).points.reverse(), 100);
    for (const m of [d, e]) {
      close(m.center[0], 14000);
      close(m.center[1], 540);
      close(m.angleDeg, degrees);
      close(m.lengthMm, 9);
      close(m.widthMm, 3);
      close(m.elongation, 3);
      close(m.solidity, 1);
    }
    assert.equal(d.shape, 'diamond');
    assert.equal(e.shape, 'ellipse');
    close(d.areaMm2, 13.5);
    close(d.fill, 0.5);
    close(e.fill, Math.PI / 4, 0.002);
    close(d.perimeterMm, 2 * Math.hypot(9, 3));
    close(d.circularity, 4 * Math.PI * 13.5 / (d.perimeterMm ** 2));
  }
});

test('filled moments are independent of dense tracing on just one edge', () => {
  const points = [[0, 0], [1, 0], [2, 0], [15, 0], [40, 0], [40, 10], [0, 10]];
  const m = measureObject(points, 20);
  close(m.center[0], 20);
  close(m.center[1], 5);
  close(m.lengthMm, 20);
  close(m.widthMm, 5);
  close(m.angleDeg, 0);
  assert.equal(m.shape, 'irregular');
  const concave = measureObject([[10, 10], [40, 10], [40, 15], [15, 15], [15, 40], [10, 40]], 10);
  assert.equal(concave.shape, 'irregular');
  assert.ok(concave.solidity < 0.6);
});

test('direction is relative to trunk, with a symmetric threshold and resolution guard', () => {
  for (const [deg, expected] of [[-20, 'transverse'], [20, 'transverse'], [21, 'oblique'], [69, 'oblique'],
    [70, 'axial'], [90, 'axial'], [110, 'axial'], [159, 'oblique'], [160, 'transverse']]) {
    assert.equal(measureObject(shape(50, 50, 40, 10, deg + 15).points, 10, 15).direction, expected);
  }
  const round = measureObject(shape(30, 30, 15, 15, 42, 48).points, 10);
  assert.equal(round.shape, 'round');
  assert.equal(round.angleDeg, null);
  const narrow = measureObject(shape(20, 20, 30, 2).points, 10);
  assert.equal(narrow.shape, 'unknown');
  assert.equal(narrow.direction, 'unknown');
  const single = measureObject([[52, 33]], 100);
  assert.equal(single.areaMm2, null);
  assert.equal(single.angleDeg, null);
  assert.deepEqual(single.center, [52, 33]);
});

test('counts and measured shape are separate from anatomy, approval and manual overrides', () => {
  const objects = [
    shape(30, 30, 20, 8),
    { ...shape(80, 40, 20, 8, 90), kind: 'other', shapeOverride: 'ellipse' },
    { ...point(80, 70), kind: 'unknown', status: 'pending' },
    { ...shape(50, 50, 10, 10, 0, 32), kind: 'knob', status: 'rejected' },
  ];
  const m = summarizePatterns(objects, 100, 100, 10);
  assert.equal(m.count, 3);
  assert.equal(m.densityPer100Cm2, 3);
  assert.equal(m.knobCount, 0);
  assert.equal(m.otherDensityPer100Cm2, 1);
  assert.equal(m.unknownCount, 1);
  assert.equal(m.unknownShapeCount, 1);
  assert.equal(m.diamondCount, 1);
  assert.equal(m.ellipseCount, 1);
  assert.equal(m.diamondPct, 50);
  close(m.shapeDiversity, Math.log(2));
  assert.equal(m.orientedCount, 2);
  assert.equal(m.transversePct, 50);
  assert.equal(m.axialPct, 50);
  close(m.directionBalance, 0);
  close(m.orientationStrength, 0);
  assert.equal(m.dispersionDeg, null);
  close(m.meanLengthMm, 20);
  close(m.medianAreaMm2, 80);
});

test('coverage is a clipped winding-independent union, with nested and intersecting polygons', () => {
  const a = box(10, 10, 30, 30), b = box(20, 25, 30, 35);
  b.points.reverse();
  const c = box(21, 28, 4, 4);
  const s = summarizePatterns([a, b, c], 100, 100, 10);
  close(s.coveragePct, (900 + 1050 - 20 * 15) / 100);
  const d = shape(50, 50, 20, 20), e = shape(60, 50, 20, 20);
  close(summarizePatterns([d, e], 100, 100, 10).coveragePct, 3.5);
  // A 10 mm inset clips half the diamond. Its centre sits on the included left edge.
  const cropped = summarizePatterns([shape(10, 50, 20, 20), point(90, 50)], 100, 100, 10, 0, 10);
  close(cropped.coveragePct, 100 * 100 / 6400);
  close(cropped.areaCm2, 64);
  close(cropped.densityPer100Cm2, 100 / 64);
  assert.equal(cropped.edgeCount, 1);
  assert.equal(cropped.outlinedCount, 0);
  assert.equal(cropped.meanLengthMm, null);
  assert.equal(cropped.count, 1);
  // An outline whose centre is outside still contributes its visible area to cover.
  const outside = summarizePatterns([shape(90, 50, 20, 20)], 100, 100, 10, 0, 10);
  assert.equal(outside.count, 0);
  close(outside.coveragePct, cropped.coveragePct);
});

test('absent observations, centres without outlines, and distances retain distinct meanings', () => {
  const empty = summarizePatterns([], 100, 100, 10);
  assert.equal(empty.count, 0);
  assert.equal(empty.coveragePct, 0);
  for (const key of ['medianAreaMm2', 'meanFill', 'directionBalance', 'dispersionDeg', 'nearestNeighborMm',
    'aggregationRatio', 'shapeDiversity', 'bandMembershipPct', 'bandSpacingMm', 'bandContinuityPct']) {
    assert.equal(empty[key], null, key);
  }
  const a = summarizePatterns([point(10, 10)], 100, 100, 10);
  assert.equal(a.coveragePct, null);
  assert.equal(a.nearestNeighborMm, null);
  const b = summarizePatterns([point(10, 10), point(40, 50)], 100, 100, 20);
  close(b.nearestNeighborMm, 25);
  close(b.aggregationRatio, 25 / (0.5 * Math.sqrt(2500 / 2) + (0.0514 + 0.041 / Math.sqrt(2)) * 100));
});

test('transverse bands model positions independently of shape orientation', () => {
  const objects = [];
  for (const y of [20, 50, 80]) {
    for (const x of [10, 35, 60, 85]) objects.push({ ...shape(x, y, 16, 5, 90), id: objects.length + 1 });
  }
  const a = summarizePatterns(objects, 100, 100, 10);
  close(a.directionBalance, -1);
  close(a.orientationStrength, 1);
  assert.equal(a.bandCount, 3);
  close(a.bandMembershipPct, 100);
  close(a.bandContinuityPct, 20);
  close(a.bandSpacingMm, 30);
  const bands = findBands(objects, 100, 100, 10);
  assert.deepEqual(bands[0], { ids: [1, 2, 3, 4], start: [0, 20], end: [100, 20] });
  const b = summarizePatterns(objects, 100, 100, 10, 90);
  assert.equal(b.bandCount, 4);
  close(b.bandSpacingMm, 25);
  close(b.directionBalance, 1);
  const centres = [point(10, 10), point(45, 10), point(80, 10)];
  const lone = summarizePatterns(centres, 100, 100, 10);
  assert.equal(lone.bandCount, 1);
  assert.equal(lone.bandSpacingMm, null);
  assert.equal(lone.bandContinuityPct, null);
  assert.equal(findBands([point(10, 10), point(12, 10), point(16, 10)], 100, 100, 10).length, 0);
});

test('shape and sampling validation reject unusable dimensions', () => {
  assert.throws(() => measureObject([], 100));
  assert.throws(() => measureObject([[4, 5]], 0));
  assert.throws(() => measureObject([[1, 1], [1, 2], [1, 3]], 100));
  assert.throws(() => measureObject([[1, NaN]], 100));
  assert.throws(() => summarizePatterns([], 0, 500, 100));
  assert.throws(() => summarizePatterns([], 500, 500, 100, 0, 25));
});

test('sloping bands follow the marked trunk and clip to the counting window', () => {
  for (const axis of [-80, 0, 15, 45, 80]) {
    const a = (axis + 4) * Math.PI / 180;
    const c = Math.cos(a), s = Math.sin(a);
    const objects = [];
    for (const h of [-14, 14]) for (const u of [-36, 0, 36]) {
      objects.push({ id: objects.length + 1, ...point(50 + c * u - s * h, 50 + s * u + c * h) });
    }
    const bands = findBands(objects, 100, 100, 10, axis, 5);
    assert.deepEqual(bands.map(b => b.ids), [[1, 2, 3], [4, 5, 6]]);
    for (const b of bands) for (const xy of [b.start, b.end]) {
      assert.ok(xy.every(v => v >= 5 && v <= 95));
    }
    close(summarizePatterns(objects, 100, 100, 10, axis, 5).bandSpacingMm, 28);
  }
  assert.equal(findBands([point(10, 10), point(10, 10), point(80, 10)], 100, 100, 10).length, 0);
});

test('bands measure the union of projected intervals without double counting', () => {
  const members = [box(10, 10, 30, 8), box(20, 10, 30, 8), box(72, 10, 20, 8)];
  const s = summarizePatterns(members, 100, 100, 10);
  close(s.bandContinuityPct, 60);
  close(s.coveragePct, 4.8);
});

test('tapered diamonds with worn tips remain distinct from round and oval outlines', () => {
  // Cut 15% off the tips, yielding a footprint that fills 64% of its box.
  const t = 1.5;
  const clipped = [[-10,-t],[-t,-10],[t,-10],[10,-t],[10,t],[t,10],[-t,10],[-10,t]];
  const points = clipped.map(([x, y]) => [20 + x, 40 + 3*y]);
  const m = measureObject(points, 100);
  assert.equal(m.shape, 'diamond');
  assert.equal(m.direction, 'axial');
  assert.equal(measureObject(shape(20,40,60,20,90,32).points, 100).shape, 'ellipse');
});
