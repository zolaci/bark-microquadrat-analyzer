import { t } from '../i18n/index.js';

// Match the 38px mobile thumb. Its centre cannot reach either edge.
function trackBounds(input) {
  const { left, width } = input.getBoundingClientRect();
  const thumb = Math.min(38, width / 2);
  return { start: left + thumb / 2, length: width - thumb };
}

export function valueAtTap(input, x, bounds = trackBounds(input)) {
  const fraction = Math.max(0, Math.min(1, (x - bounds.start) / bounds.length));
  return Number(input.min) + fraction * (Number(input.max) - Number(input.min));
}

// Keep the native range for keyboard access, step rounding and clamping.
// The touch wrapper prevents the browser changing it before intent is clear.
function setValue(input, value) {
  if (input.disabled) return;
  const before = input.value;
  input.value = String(value);
  if (input.value !== before) input.dispatchEvent(new Event('input', { bubbles: true }));
}

export function sliderGesture(input, x, y, startedAt) {
  const analysisSlider = ['slider-kernel', 'slider-min-area', 'slider-min-line'].includes(input.id);
  const initial = input.value;
  const bounds = trackBounds(input);
  const fraction = (Number(initial) - input.min) / (input.max - input.min);
  const offset = x - (bounds.start + fraction * bounds.length);
  const onThumb = Math.abs(offset) <= 24;
  const heldThumb = (time) => onThumb && time - startedAt >= 350;
  let intent;

  function move(touch, time) {
    const dx = touch.clientX - x, dy = touch.clientY - y;
    if (!intent && Math.hypot(dx, dy) > 8) {
      // Lock the first direction. An adjustment may reverse without paging.
      if (Math.abs(dx) <= Math.abs(dy) * 1.6) intent = 'scroll';
      else if (analysisSlider || dx > 0 || heldThumb(time)) intent = 'adjust';
      else intent = 'navigate';
    }
    if (intent === 'adjust') {
      setValue(input, valueAtTap(input, touch.clientX - (onThumb ? offset : 0), bounds));
    }
  }

  return {
    move,
    get navigating() { return intent === 'navigate'; },
    // Return true when the slider consumed the gesture, blocking page changes.
    end(touch, time) {
      move(touch, time);
      if (!intent && !heldThumb(time)) setValue(input, valueAtTap(input, x, bounds));
      if (input.value !== initial) input.dispatchEvent(new Event('change', { bubbles: true }));
      return intent !== 'navigate';
    },
    cancel() {
      if (intent === 'adjust') setValue(input, initial);
    },
  };
}

export function initMobileSliders() {
  if (!navigator.maxTouchPoints && !matchMedia('(pointer:coarse)').matches) return;
  for (const input of document.querySelectorAll('.param-slider')) {
    const track = document.createElement('div');
    track.className = 'slider-track';
    input.before(track);
    track.append(input);

    // A compact tablet can also be used with a mouse or pen.
    track.onpointerdown = (event) => {
      if (event.target !== track || event.pointerType === 'touch' || event.button || input.disabled) return;
      const initial = input.value;
      input.focus({ preventScroll: true });
      track.setPointerCapture(event.pointerId);
      setValue(input, valueAtTap(input, event.clientX));
      track.onpointermove = (e) => {
        if (e.pointerId === event.pointerId) setValue(input, valueAtTap(input, e.clientX));
      };
      track.onlostpointercapture = (e) => {
        if (e.pointerId !== event.pointerId) return;
        track.onpointermove = track.onlostpointercapture = null;
        if (input.value !== initial) input.dispatchEvent(new Event('change', { bubbles: true }));
      };
    };

    if (input.id === 'slider-kernel' || input.id === 'slider-graduation-sensitivity') {
      const hint = document.createElement('p');
      hint.className = 'slider-hint';
      hint.dataset.i18n = input.id === 'slider-kernel' ? 'phone.analysisSliderHint' : 'phone.sliderHint';
      hint.textContent = t(hint.dataset.i18n);
      track.closest('.param-row').before(hint);
    }
  }
}
