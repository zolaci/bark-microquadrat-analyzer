import test from 'node:test';
import assert from 'node:assert/strict';
import { sliderGesture } from '../src/ui/mobileSliders.js';
import { swipeDestination } from '../src/ui/mobile.js';

// The 38px thumb moves between x=50 and x=250.
const finger = (clientX, clientY = 10) => ({ clientX, clientY });
function slider() {
  const events = [];
  const input = Object.assign(new EventTarget(), {
    min: '0',
    max: '100',
    value: '50',
    getBoundingClientRect: () => ({ left: 31, width: 238 }),
  });
  for (const type of ['input', 'change']) {
    input.addEventListener(type, () => events.push([type, input.value]));
  }
  return { input, events };
}

test('left swipes on the thumb or track navigate to Image without ever adjusting', () => {
  for (const x of [150, 230]) {
    const { input, events } = slider();
    const drag = sliderGesture(input, x, 10, 0);
    drag.move(finger(x - 20), 60);
    assert.equal(drag.end(finger(x - 90), 500), false);
    assert.equal(swipeDestination('workflow', -90, 0), 'image');
    assert.equal(input.value, '50');
    assert.deepEqual(events, []);
  }
});

test('a rightward start adjusts live and remains an adjustment after reversing direction', () => {
  const { input, events } = slider();
  const drag = sliderGesture(input, 150, 10, 0);
  drag.move(finger(200), 60);
  assert.equal(input.value, '75');
  drag.move(finger(100), 200);
  assert.equal(input.value, '25');
  assert.equal(drag.end(finger(70), 240), true);
  assert.deepEqual(events, [['input', '75'], ['input', '25'], ['input', '10'], ['change', '10']]);
});

test('holding the thumb allows dragging left and keeps the original grab offset', () => {
  const { input } = slider();
  sliderGesture(input, 160, 10, 0).end(finger(160), 500);
  assert.equal(input.value, '50');
  const drag = sliderGesture(input, 160, 10, 100);
  drag.move(finger(161), 180);
  assert.equal(drag.end(finger(80), 500), true);
  assert.equal(input.value, '10');
});

test('tapping sets the value directly and a fast flick never counts as a tap', () => {
  const { input, events } = slider();
  assert.equal(sliderGesture(input, 200, 10, 0).end(finger(201), 30), true);
  assert.deepEqual(events, [['input', '75'], ['change', '75']]);
  assert.equal(sliderGesture(input, 200, 10, 40).end(finger(115), 100), false);
  assert.equal(input.value, '75');
});

test('short left swipes, scrolling, and touches on disabled controls leave values unchanged', () => {
  const { input, events } = slider();
  const scroll = sliderGesture(input, 210, 10, 0);
  scroll.move(finger(215, 50), 60);
  assert.equal(scroll.end(finger(90, 60), 100), true);
  sliderGesture(input, 210, 10, 0).end(finger(190), 80);
  input.disabled = true;
  sliderGesture(input, 210, 10, 0).end(finger(240), 80);
  assert.deepEqual(events, []);
});

test('cancelling an adjustment restores the value without committing it', () => {
  const { input, events } = slider();
  const drag = sliderGesture(input, 150, 10, 0);
  drag.move(finger(200), 60);
  drag.cancel();
  assert.deepEqual(events, [['input', '75'], ['input', '50']]);
});

test('4/a sliders respond immediately to a left drag without paging', () => {
  for (const id of ['slider-kernel', 'slider-min-area', 'slider-min-line']) {
    const { input } = slider();
    input.id = id;
    const drag = sliderGesture(input, 150, 10, 0);
    drag.move(finger(90), 40);
    assert.equal(input.value, '20');
    assert.equal(drag.navigating, false);
    assert.equal(drag.end(finger(60), 70), true);
  }
});
