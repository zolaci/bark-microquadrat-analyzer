const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi));

export function cursorCm(x, y, { view, pxPerCm: p, imageInfo }) {
  if (x == null || y == null || !imageInfo || !Number.isFinite(p) || p <= 0) return null;
  const u = (x - view.panX) / view.scale,
    v = (y - view.panY) / view.scale;
  if (!(u >= 0 && u < imageInfo.width && v >= 0 && v < imageInfo.height)) return null;
  return [u / p, v / p];
}

// Half a viewport of space at each end lets either image edge reach the centre.
export function scrollAxis(viewport, image, scale, pan) {
  const span = image * scale;
  const start = viewport / 2;
  const size = viewport / (span + viewport);
  const fraction = span ? clamp((start - pan) / span, 0, 1) : 0;
  return { size, fraction, start, span };
}

export function panAt(axis, fraction) {
  return axis.start - axis.span * clamp(fraction, 0, 1);
}

// Keep the same half-viewport travel as the scrollbars. Preserve the
// untouched axis, including fractional trackpad movement.
export function scrollView(view, event, rect, image) {
  const offset = (delta, pan, extent, pixels) => {
    if (!delta) return pan;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? extent : 1;
    return clamp(pan - delta * unit, extent/2 - pixels*view.scale, extent/2);
  };
  return {
    panX: offset(event.deltaX, view.panX, rect.width, image.naturalWidth),
    panY: offset(event.deltaY, view.panY, rect.height, image.naturalHeight),
  };
}

export function attachScrollbars(onPan) {
  const tracks = ['x', 'y'].map((axis, i) => {
    const el = document.getElementById('pan-' + axis);
    const thumb = el.firstElementChild;
    const pos = (e) => (i ? e.clientY : e.clientX);
    const length = (e) => (i ? e.clientHeight : e.clientWidth);
    const move = (f) => onPan(i ? 'panY' : 'panX', panAt(info, f));
    let info, drag;
    el.onpointerdown = (e) => {
      if (!info?.span || e.button !== 0) return;
      if (e.target !== thumb) {
        const back = pos(e) < thumb.getBoundingClientRect()[i ? 'top' : 'left'];
        move(info.fraction + ((back ? -1 : 1) * length(el)) / info.span);
        return;
      }
      el.setPointerCapture(e.pointerId);
      drag = { pos: pos(e), fraction: info.fraction };
    };
    el.onpointermove = (e) => {
      if (drag) move(drag.fraction + (pos(e) - drag.pos) / Math.max(1, length(el) - length(thumb)));
    };
    el.onlostpointercapture = () => {
      drag = null;
    };
    el.onkeydown = (e) => {
      if (!info?.span) return;
      const page = length(el);
      const delta = {
        Home: -info.span,
        End: info.span,
        PageDown: page,
        PageUp: -page,
        ArrowUp: -24,
        ArrowDown: 24,
        ArrowLeft: -24,
        ArrowRight: 24,
      }[e.key];
      if (delta != null) {
        e.preventDefault();
        move(info.fraction + delta / info.span);
      }
    };
    return (view, image) => {
      if (!length(el)) return;
      info = scrollAxis(
        length(el),
        image?.[i ? 'naturalHeight' : 'naturalWidth'] ?? 0,
        view.scale,
        view[i ? 'panY' : 'panX'],
      );
      const size = Math.min(length(el), Math.max(18, info.size * length(el)));
      thumb.style[i ? 'height' : 'width'] = size + 'px';
      thumb.style[i ? 'top' : 'left'] = info.fraction * (length(el) - size) + 'px';
      el.setAttribute('aria-valuenow', String(Math.round(info.fraction * 100)));
      el.setAttribute('aria-disabled', String(!info.span));
      el.tabIndex = info.span ? 0 : -1;
    };
  });
  return (view, image) => tracks.forEach((sync) => sync(view, image));
}

// Keep the image point originally under the fingers under their new midpoint.
export function gestureView(view, start, current, minScale = 0.02, maxScale = 50) {
  const scale = clamp((view.scale * current.distance) / start.distance, minScale, maxScale);
  const ratio = scale / view.scale;
  return {
    scale,
    panX: current.x - (start.x - view.panX) * ratio,
    panY: current.y - (start.y - view.panY) * ratio,
  };
}

export function touchCentre(touches, rect) {
  const [a, b = a] = touches;
  return {
    x: (a.clientX + b.clientX) / 2 - rect.left,
    y: (a.clientY + b.clientY) / 2 - rect.top,
    distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
  };
}

// Use magnification relative to Fit so a phone photo and a small sample behave
// alike. Limit each circle by local spacing to keep adjacent positions distinct.
export function graduationStyle(zoom, spacing) {
  const growth = Math.sqrt(Math.max(1, zoom));
  return {
    radius: clamp(Math.min(9 * growth, spacing * 0.42), Math.min(6, 2 + growth), 22),
    font: Math.round(clamp(16 + 4 * growth, 20, 29)),
  };
}
