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
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const width = Math.ceil(Math.max(...lines.map((s) => ctx.measureText(s).width))) + 18;
  const height = lines.length * 17 + 10;
  const left = Math.max(2, x + width + 12 < w ? x + 10 : x - width - 10);
  const top = Math.max(2, Math.min(h - height - 2, y - height - 7));
  ctx.fillStyle = '#192832';
  ctx.strokeStyle = '#ffda60';
  ctx.lineWidth = active ? 2 : 1;
  ctx.fillRect(left, top, width, height);
  ctx.strokeRect(left, top, width, height);
  lines.forEach((text, i) => {
    ctx.fillStyle = i ? '#eef6fa' : '#ffda60';
    ctx.fillText(text, left + 9, top + 14 + i * 17);
  });
  ctx.restore();
}
