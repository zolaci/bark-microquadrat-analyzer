import test from 'node:test';
import assert from 'node:assert/strict';
import { gestureView, touchCentre } from '../src/ui/viewport.js';
import { mobileHint } from '../src/ui/mobile.js';
import en from '../src/i18n/en.js';
import hu from '../src/i18n/hu.js';

const rect = { left: 16, top: 92 };
const finger = (clientX, clientY) => ({ clientX, clientY });
const view = { panX: -50, panY: 10, scale: 2 };

test('one finger pans in CSS pixels, independent of the canvas offset', () => {
  const start = touchCentre([finger(126, 182)], rect);
  const end = touchCentre([finger(100, 200)], rect);
  assert.deepEqual(start, { x: 110, y: 90, distance: 1 });
  assert.deepEqual(gestureView(view, start, end), { panX: -76, panY: 28, scale: 2 });
});

test('pinching preserves the image point at the moving midpoint, including at the scale limits', () => {
  const start = touchCentre([finger(76, 182), finger(176, 182)], rect);
  const end = touchCentre([finger(66, 202), finger(266, 202)], rect);
  for (const [a, b, scale] of [
    [start, end, 4],
    [end, start, 1.5],
    [start, { ...end, distance: 900 }, 5],
  ]) {
    const next = gestureView(view, a, b, 1.5, 5);
    assert.equal(next.scale, scale);
    assert.equal((b.x - next.panX) / next.scale, (a.x - view.panX) / view.scale);
    assert.equal((b.y - next.panY) / next.scale, (a.y - view.panY) / view.scale);
  }
  assert.equal(touchCentre([finger(5, 5), finger(5, 5)], rect).distance, 1);
});

test('mobile guidance follows ruler, inspection, and depth tools in both languages', () => {
  const ready = { opencvStatus: 'ready', image: {}, view: {}, analysis: {} };
  const examples = [
    [{}, 'phone.rectify'],
    [{ mode: 'DRAW_POLYLINE' }, 'phone.ruler'],
    [{ mode: 'EDIT_POINTS' }, 'phone.addHint'],
    [{ mode: 'EDIT_POINTS' }, 'phone.removeHint', true],
    [{ rectification: { currentLine: {} } }, 'phone.calibrate'],
    [{ mode: 'CALIB_P2' }, 'phone.second'],
    [{ rectification: { lines: [{}] } }, 'guide.bottom'],
    [{ rectification: { lines: [{}, {}] } }, 'guide.rectify'],
    [{ pxPerCm: 10 }, 'phone.analyze'],
    [{ mode: 'CROP_DRAG' }, 'guide.crop'],
    [{ mode: 'ADD_DEPTH' }, 'phone.depth'],
    [{ hoverDepthId: 0 }, 'phone.reading'],
    [{ mode: 'INSPECT' }, 'phone.inspect'],
    [{ view: { zoomBoxActive: true } }, 'guide.zoom'],
    [{ mode: 'INSPECT', busy: true }, 'guide.working'],
  ];
  for (const [patch, key, removing] of examples) {
    assert.equal(mobileHint({ ...ready, ...patch }, removing), key);
    assert.ok(en[key] && hu[key]);
  }
});
