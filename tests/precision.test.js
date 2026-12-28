import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { arrowLift, resolveTip } from '../src/ui/precision.js';
import { valueAtTap } from '../src/ui/mobileSliders.js';
import { cameraError } from '../src/ui/camera.js';
import { fitWithScale, scaleMarks } from '../src/image/mobileScale.js';
import en from '../src/i18n/en.js';
import hu from '../src/i18n/hu.js';

const state = (mode = null, scale = 2) => ({
  mode,
  view: { panX: -10, panY: 20, scale },
  imageInfo: { width: 300, height: 200 },
  rectification: {
    currentLine: {
      polyline: [
        [0, 40],
        [200, 40],
      ],
      points: [
        [10, 40],
        [30, 40],
        [50, 40],
      ],
    },
    calibRef1Idx: mode === 'CALIB_P2' ? 1 : null,
  },
});

test('the mobile camera has a live view, a rear camera fallback and a separate gallery input', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<video[^>]+id="camera-preview"[^>]+playsinline/);
  assert.match(html, /<input[^>]+id="camera-input"[^>]+accept="image\/\*" capture="environment"/);
  assert.doesNotMatch(html.match(/<input[^>]+id="file-input"[^>]*>/)[0], /capture/);
  assert.equal((html.match(/capture="/g) || []).length, 1);
  for (const locale of [en, hu]) {
    for (const key of [
      'phone.photo',
      'phone.aim',
      'tool.pointer',
      'phone.sliderHint',
      'camera.denied',
      'camera.unavailable',
      'camera.native',
      'demo.arrowOn',
      'demo.arrowOff',
      'demo.aimPatch',
      'demo.aimPath',
      'demo.aimEndpoint',
    ])
      assert.ok(locale[key], key);
  }
});

test('blocked camera permissions give different advice from hardware problems', () => {
  for (const name of ['NotAllowedError', 'PermissionDeniedError', 'SecurityError'])
    assert.equal(cameraError({ name }), 'camera.denied');
  for (const name of ['NotFoundError', 'NotReadableError', 'AbortError'])
    assert.equal(cameraError({ name }), 'camera.failed');
});

test('the precision arrow clears a thumb and adapts to short canvases', () => {
  assert.equal(arrowLift(121), 80);
  assert.equal(arrowLift(247), 114);
  assert.equal(arrowLift(369), 148);
  assert.equal(arrowLift(640), 148);
  for (const height of [172, 190, 280, 370, 640]) assert.ok(height / 2 + arrowLift(height) < height);
});

test('tap positions map to the limits and centre of the slider thumb track', () => {
  const slider = { min: '0.1', max: '0.9', getBoundingClientRect: () => ({ left: 80, width: 238 }) };
  assert.equal(valueAtTap(slider, 79), 0.1);
  assert.equal(valueAtTap(slider, 99), 0.1);
  assert.equal(valueAtTap(slider, 199), 0.5);
  assert.equal(valueAtTap(slider, 299), 0.9);
  assert.equal(valueAtTap(slider, 320), 0.9);
});

test('trace, inspection, depth and readout use the exact same image coordinates at the tip', () => {
  for (const mode of [null, 'DRAW_POLYLINE', 'INSPECT', 'ADD_DEPTH']) {
    assert.deepEqual(resolveTip([50, 100], state(mode)).point, [30, 40]);
    assert.deepEqual(resolveTip([110, 180], state(mode, 4)).point, [30, 40]);
    assert.equal(resolveTip([50, 19], state(mode)).reason, 'phone.aimImage');
    assert.equal(resolveTip([590, 150], state(mode)).reason, 'phone.aimImage');
  }
});

test('addition projects exactly onto the reference scale, deletion and calibration snap to a numbered mark', () => {
  const edit = state('EDIT_POINTS');
  assert.deepEqual(resolveTip([52, 124], edit, false), { point: [31, 40], label: 'phone.addMark' });
  assert.equal(resolveTip([52, 135], edit, false).reason, 'phone.aimScale');
  assert.deepEqual(resolveTip([52, 124], edit, true), {
    point: [30, 40],
    mark: 1,
    label: 'phone.deleteMark',
  });
  assert.equal(resolveTip([90, 130], edit, true).reason, 'phone.aimMark');
  assert.equal(resolveTip([10, 100], state('CALIB_P1')).mark, 0);
  assert.equal(resolveTip([50, 100], state('CALIB_P2')).reason, 'phone.differentMark');
  assert.equal(resolveTip([90, 100], state('CALIB_P2')).mark, 2);
  assert.ok(resolveTip([70, 120], edit, false, null, [30, 40]).reason);
  assert.deepEqual(resolveTip([50, 100], edit, false, null, [30, 40]).point, [30, 40]);
});

test('only the guided trace snaps to the printed division at overview zoom', () => {
  const trace = state('DRAW_POLYLINE', 0.2);
  assert.deepEqual(resolveTip([0, 29], trace, false, null, [30, 40]).point, [30, 40]);
  assert.deepEqual(resolveTip([0, 29], trace).point, [50, 45]);
  assert.equal(resolveTip([15, 29], trace, false, null, [30, 40]).reason, 'phone.aimTarget');
});

test('guided calibration cannot accidentally confirm a neighbouring graduation', () => {
  const calibration = state('CALIB_P1', 1);
  assert.equal(resolveTip([4, 60], calibration, false, null, [10, 40]).mark, 0);
  assert.equal(resolveTip([19, 60], calibration, false, null, [10, 40]).reason, 'phone.aimTarget');
  assert.equal(resolveTip([19, 60], calibration).mark, 1);
});

test('the mobile inspector accepts only a patch identified by the final masks', () => {
  const inspect = state('INSPECT');
  const data = new Uint8Array(300 * 200);
  inspect.analysis = { sideMask: { width: 300, height: 200, data } };
  assert.equal(resolveTip([50, 100], inspect).reason, 'phone.aimPatch');
  data[40 * 300 + 30] = 255;
  assert.equal(resolveTip([50, 100], inspect).label, 'phone.measure');
});

test('opposite corners are in image pixels for crop and screen pixels for box zoom', () => {
  const crop = state('CROP_START');
  const start = resolveTip([50, 100], crop);
  assert.deepEqual(start, { point: [30, 40], label: 'phone.corner' });
  assert.equal(resolveTip([67, 117], crop, false, start.point).reason, 'phone.widen');
  assert.equal(resolveTip([70, 120], crop, false, start.point).label, 'phone.crop');
  assert.deepEqual(resolveTip([600, 500], crop, false, start.point).point, [300, 200]);
  const zoom = state();
  zoom.view.zoomBoxActive = true;
  assert.equal(resolveTip([65, 115], zoom, false, start.point).reason, 'phone.widen');
  assert.equal(resolveTip([67, 117], zoom, false, start.point).label, 'phone.zoom');
});

test('fit reserves legible phone scale margins with bounded labels even at extreme zoom', () => {
  const { panX, panY, scale } = fitWithScale(390, 370, 1200, 1200);
  assert.ok(panX >= 38 && panY >= 38);
  assert.ok(panX + scale * 1200 <= 374 && panY + scale * 1200 <= 354);
  const marks = scaleMarks(panX, 10, 390, 120 * scale, 30);
  assert.equal(marks.length, 21);
  assert.deepEqual(
    marks.map((m) => m.label).filter((n) => n != null),
    Array.from({ length: 11 }, (_, n) => n),
  );
  assert.equal(marks[1].major, false);
  const small = scaleMarks(-10, 10000, 300, 0.05, 30);
  assert.ok(small.length < 12);
  for (const m of small) assert.ok(m.at >= 37 && m.at <= 300);
});
