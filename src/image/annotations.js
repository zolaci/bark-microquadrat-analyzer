import { t } from '../i18n/index.js';

// Shared by the screen and canvas export. No frame or preview may cover labels.
export function paintLayers(layers) {
  layers.frameAndPreviews();
  layers.junctions();
  layers.depths();
  layers.patch();
  layers.tooltip();
}

export const depthNote = (record) => t('note.depth', { value: record.depth_mm.toFixed(1) });
export function patchNote(patch) {
  const value = (key, unit) =>
    t('note.' + key) + ': ' + (Number.isFinite(patch[key]) ? patch[key].toFixed(2) + ' ' + unit : '—');
  return [
    t('note.' + patch.kind) + ' #' + patch.id,
    value('area', 'cm²'),
    value('width', 'cm'),
    value('length', 'cm'),
  ];
}

export function paintNote(ctx, lines, point, { scale, panX, panY }, active = false) {
  if (!point) return;
  const x = panX + point[0] * scale,
    y = panY + point[1] * scale;
  const { clientWidth: w, clientHeight: h } = ctx.canvas;
  if (x < 0 || y < 0 || x > w || y > h) return;
  ctx.save();
  const mobile = ctx.canvas.ownerDocument.documentElement.classList.contains('compact');
  const lineHeight = mobile ? 24 : 17;
  ctx.font = mobile ? 'bold 18px sans-serif' : 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const desired = Math.ceil(Math.max(...lines.map((s) => ctx.measureText(s).width))) + 18;
  const width = mobile ? Math.min(w - 4, desired) : desired;
  const height = lines.length * lineHeight + 10;
  const left = Math.max(2, x + width + 12 < w ? x + 10 : x - width - 10);
  const above = y - height - 7;
  const top = Math.max(2, Math.min(h - height - 2, mobile && above < 2 ? y + 10 : above));
  ctx.fillStyle = '#192832';
  ctx.strokeStyle = '#ffda60';
  ctx.lineWidth = active ? 2 : 1;
  ctx.fillRect(left, top, width, height);
  ctx.strokeRect(left, top, width, height);
  lines.forEach((text, i) => {
    ctx.fillStyle = i ? '#eef6fa' : '#ffda60';
    if (mobile) ctx.fillText(text, left + 9, top + 17 + i * lineHeight, Math.max(1, width - 18));
    else ctx.fillText(text, left + 9, top + 14 + i * 17);
  });
  ctx.restore();
}

// A straight measured segment can have only two vertices, far from the pointer.
export function nearestDepth(records, point, scale, radius = 20) {
  if (!point) return null;
  let nearest = null,
    best = radius / scale, bestAnchor = Infinity;
  for (const record of records) {
    const line = record.sub_seg?.length ? record.sub_seg : [record.projected_pt ?? record.click_pt];
    for (let i = 0; i < line.length; i++) {
      if (!line[i]) continue;
      const [x, y] = line[Math.max(0, i - 1)];
      const dx = line[i][0] - x,
        dy = line[i][1] - y;
      const u = point[0] - x,
        v = point[1] - y;
      const t = Math.max(0, Math.min(1, (u * dx + v * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(u - t * dx, v - t * dy);
      const anchor = record.projected_pt ?? record.click_pt;
      const distance = anchor ? Math.hypot(point[0]-anchor[0],point[1]-anchor[1]) : Infinity;
      if (d < best - 1e-8 || (nearest != null && Math.abs(d-best) < 1e-8 && distance < bestAnchor)) {
        bestAnchor = distance;
        best = d;
        nearest = record.id;
      }
    }
  }
  return nearest;
}
