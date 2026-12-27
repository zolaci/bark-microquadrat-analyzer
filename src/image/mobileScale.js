// The top and left margins reserve space for upright numbers. Units are
// shared at the corner so even a 10 cm sample can be read on a phone.
const inset = 38;

export function fitWithScale(width, height, imageWidth, imageHeight) {
  const scale = Math.min(
    Math.max(1, width - inset - 16) / imageWidth,
    Math.max(1, height - inset - 16) / imageHeight,
  );
  return {
    scale,
    panX: (width - imageWidth * scale + inset - 16) / 2,
    panY: (height - imageHeight * scale + inset - 16) / 2,
  };
}

// Work in half-centimetres. Bound the iteration by the visible span even
// for extreme calibration and zoom values. Hide crowded labels, not marks.
export function scaleMarks(origin, length, extent, step, labelSpace) {
  const half = step / 2;
  const interval = Math.max(1, Math.ceil(labelSpace / step)) * 2;
  const stride = half >= 4 ? 1 : interval;
  const start = Math.max(0, Math.ceil((inset - 1 - origin) / (stride * half))) * stride;
  const stop = Math.min(2 * length + 0.002, (extent - origin) / half);
  const marks = [];
  for (let n = start; n <= stop; n += stride) {
    marks.push({ at: origin + n * half, major: n % 2 === 0, label: n % interval ? null : n / 2 });
  }
  return marks;
}

export function paintMobileScale(ctx, iw, ih, pxPerCm, scale, panX, panY) {
  const { clientWidth: width, clientHeight: height } = ctx.canvas;
  const step = pxPerCm * scale;
  const x = Math.max(inset, panX),
    y = Math.max(inset, panY);
  const green = '#62ffb5';
  ctx.save();
  ctx.strokeStyle = green;
  ctx.lineWidth = 2;
  ctx.strokeRect(panX, panY, iw * scale, ih * scale);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  function text(label, cx, cy) {
    ctx.strokeStyle = '#0c1820';
    ctx.lineWidth = 5;
    ctx.strokeText(label, cx, cy);
    ctx.fillStyle = green;
    ctx.fillText(label, cx, cy);
  }
  ctx.font = 'bold 17px sans-serif';
  text('cm', x - 23, y - 22);
  ctx.font = 'bold 20px sans-serif';
  function axis(vertical, origin, length, extent, margin) {
    const digits = Math.ceil(length).toString().length;
    const space = vertical ? 27 : 12 * digits + 6;
    for (const { at, major, label } of scaleMarks(origin, length, extent, step, space)) {
      ctx.strokeStyle = major ? green : '#8be9ff';
      ctx.lineWidth = major ? 2 : 1.5;
      const end = margin - (major ? 9 : 5);
      ctx.beginPath();
      if (vertical) {
        ctx.moveTo(margin, at);
        ctx.lineTo(end, at);
      } else {
        ctx.moveTo(at, margin);
        ctx.lineTo(at, end);
      }
      ctx.stroke();
      if (label == null) continue;
      const s = String(label);
      const halfWidth = ctx.measureText(s).width / 2;
      if (vertical) {
        if (at + 10 > height) continue;
        // Longer labels need a little more room than the fitted margin.
        text(s, Math.max(halfWidth + 2, margin - 23), at);
      } else if (at + halfWidth <= width) text(s, at, margin - 22);
    }
  }
  axis(false, panX, iw / pxPerCm, width, y);
  axis(true, panY, ih / pxPerCm, height, x);
  ctx.restore();
}
