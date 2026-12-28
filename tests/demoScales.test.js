import assert from 'node:assert/strict';
import test from 'node:test';
import { graduationCorrections, referenceScales } from '../src/ui/demoScales.js';
import { computeCalibratedCmCoords, computeRectificationGeometry } from '../src/algorithms/rectification.js';
import { computeMarginCropRows } from '../src/image/cropUtils.js';

test('both demo scales follow 101 separate millimetre divisions from 0 to 10 cm', () => {
  const lines = referenceScales.map(points => {
    assert.equal(points.length, 101);
    for (let i = 1; i < points.length; i++) {
      const gap = points[i][0] - points[i - 1][0];
      assert.ok(gap > 10 && gap < 17);
    }
    const cmCoords = computeCalibratedCmCoords(points.length, 40, 50, 1);
    assert.deepEqual([0, 40, 50, 100].map(i => cmCoords[i]), [0, 4, 5, 10]);
    return { points, cmCoords };
  });
  const { outW, outH, targetPxCm } = computeRectificationGeometry(...lines, false);
  assert.deepEqual([outW, outH], [1432, 2004]);
  assert.equal(computeMarginCropRows(29, 13, targetPxCm, outH).newHeight, 1403);
});

test('a duplicate cannot compensate for a missing mark in the demo', () => {
  for (const reference of referenceScales) {
    const points = reference.slice();
    const check = () => graduationCorrections(points, reference);
    assert.deepEqual(check(), []);
    points.splice(40, 1);
    const missing = { point: reference[40], action: 'add' };
    assert.deepEqual(check(), [missing]);
    const duplicate = [points[39][0] + 2, points[39][1]];
    points.splice(40, 0, duplicate);
    assert.deepEqual(check(), [{ point: duplicate, action: 'delete' }, missing]);
    const [x, y] = reference[40];
    points[40] = [x + 1, y];
    assert.deepEqual(check(), []);
    points.pop();
    assert.deepEqual(check(), [{ point: reference[100], action: 'add' }]);
    points.push(reference[100], reference[100]);
    assert.deepEqual(check(), [{ point: reference[100], action: 'delete' }]);
  }
});
