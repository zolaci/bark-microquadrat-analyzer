import { t, onLanguageChange } from '../i18n/index.js';

// Native ranges can move on touch-down, before the browser knows whether a
// swipe is intended. On touch layouts, let the track's wrapper receive the
// gesture instead. Keep the range itself for focus, keyboard and accessibility.
export function valueAtTap(input, x) {
  const { left, width } = input.getBoundingClientRect();
  const thumb = Math.min(38, width / 2);
  const fraction = Math.max(0, Math.min(1, (x - left - thumb / 2) / (width - thumb)));
  return Number(input.min) + fraction * (Number(input.max) - Number(input.min));
}

function change(input, apply) {
  if (input.disabled) return;
  const before = input.value;
  apply();
  if (input.value === before) return;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

export function tapSlider(bar, x) {
  const input = bar.querySelector('input');
  // The range's own value setter handles min, max and step rounding.
  change(input, () => {
    input.value = String(valueAtTap(input, x));
  });
}

export function initTapSliders() {
  if (!navigator.maxTouchPoints && !matchMedia('(pointer:coarse)').matches) return;
  for (const input of document.querySelectorAll('.param-slider')) {
    const labelKey = input.labels[0].dataset.i18n;
    const row = document.createElement('div');
    row.className = 'tap-range';
    const bar = document.createElement('div');
    bar.className = 'tap-bar';
    input.before(row);
    bar.append(input);
    // A hardware mouse on a touch device can also click the bar. Touch-end
    // suppresses the generated click, so a touch is never applied twice.
    bar.onclick = (e) => {
      if (e.target === bar && e.detail) tapSlider(bar, e.clientX);
    };
    const step = (direction) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = direction < 0 ? '−' : '+';
      button.setAttribute('aria-controls', input.id);
      onLanguageChange(() => {
        const name = t(labelKey);
        button.setAttribute('aria-label', t(direction < 0 ? 'phone.decrease' : 'phone.increase', { name }));
      });
      button.onclick = () => change(input, () => input.stepUp(direction));
      return button;
    };
    row.append(step(-1), bar, step(1));
    if (input.id === 'slider-kernel' || input.id === 'slider-graduation-sensitivity') {
      const hint = document.createElement('p');
      hint.className = 'tap-range-hint';
      hint.dataset.i18n = 'phone.tapRange';
      hint.textContent = t('phone.tapRange');
      row.closest('.param-row').before(hint);
    }
  }
}
