import test from 'node:test';
import assert from 'node:assert/strict';
import { gestureView, touchCentre, graduationStyle } from '../src/ui/viewport.js';
import { mobileHint, swipeDestination } from '../src/ui/mobile.js';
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

test('mobile guidance follows reference scale, inspection, and depth tools in both languages', () => {
  const ready = { opencvStatus: 'ready', image: {}, view: {}, analysis: {} };
  const examples = [
    [{}, 'phone.rectify'],
    [{ mode: 'DRAW_POLYLINE' }, 'phone.scale'],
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

test('swipes follow tab order without wrapping or interfering with vertical scroll', () => {
  assert.equal(swipeDestination('image', -80, 5), 'workflow');
  assert.equal(swipeDestination('workflow', -80, -10), 'results');
  assert.equal(swipeDestination('results', 80, 5), 'workflow');
  assert.equal(swipeDestination('workflow', 80, 5), 'image');
  assert.equal(swipeDestination('image', 110, 0), null);
  assert.equal(swipeDestination('results', -110, 0), null);
  assert.equal(swipeDestination('workflow', 30, 0), null);
  assert.equal(swipeDestination('workflow', -100, 100), null);
});

test('phone graduation marks grow from Fit and remain bounded for dense and sparse scales', () => {
  const fit = graduationStyle(1, 25);
  const zoom = graduationStyle(4, 100);
  assert.ok(zoom.radius > fit.radius && zoom.font > fit.font);
  assert.ok(graduationStyle(4, 6).radius > graduationStyle(1, 1.5).radius);
  assert.ok(graduationStyle(4, 16).radius < 8);
  assert.deepEqual(graduationStyle(100, Infinity), { radius: 19, font: 25 });
});

test('both phone languages describe separate add and delete actions', () => {
  for (const language of [en, hu]) {
    for (const key of ['marks', 'addMark', 'deleteMark', 'status', 'more']) assert.ok(language['phone.' + key]);
    for (const key of ['addMark', 'deleteMark']) assert.ok(language['demo.editTouch'].includes(language['phone.' + key]));
  }
});
