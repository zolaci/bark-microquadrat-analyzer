import { visibleFeature } from './view.js';
import { paintNote } from '../image/annotations.js';
import { t } from '../i18n/index.js';
import { contains } from './model.js';
import { patternResults } from './results.js';

export function pickFeature(state, point, compact) {
  if (!state.pattern) return null;
  let hit = null;
  let nearest = Infinity;
  for (const { object, center } of patternResults(state).entries) {
    if (!visibleFeature(object, state.patternLayers)) continue;
    const [x, y] = center;
    const d = Math.hypot(x - point[0], y - point[1]) * state.view.scale;
    const inside = contains(object.points, point);
    if (!inside && d > (compact ? 20 : 10)) continue;
    const rank = inside ? d : d + 1000;
    if (rank < nearest) {
      nearest = rank;
      hit = object;
    }
  }
  return hit;
}

export function drawPatterns(ctx, state, png) {
  const { mode, view, patternLayers, pattern } = state;
  const edit = mode === 'PATTERN' && !png ? state.patternEdit : null;
  if (!pattern && !edit) return;
  const { scale, panX, panY } = view;
  const x = u => u * scale + panX;
  const y = v => v * scale + panY;
  const path = (points, close) => {
    ctx.beginPath();
    for (const [u, v] of points) ctx.lineTo(x(u), y(v));
    if (close) ctx.closePath();
  };
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const compact = document.documentElement.classList.contains('compact');
  ctx.font = 'bold ' + (compact ? 16 : 12) + 'px sans-serif';
  if (pattern) {
    const { entries, margin, width, height } = patternResults(state);
    if (patternLayers.areaLayer && margin) {
      ctx.beginPath();
      ctx.rect(panX, panY, width * scale, height * scale);
      ctx.rect(x(margin), y(margin), (width - 2*margin)*scale, (height - 2*margin)*scale);
      ctx.fillStyle = '#10181d88';
      ctx.fill('evenodd');
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#ffffff';
      ctx.setLineDash([6, 4]);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    const dense = entries.length > 100 && width * scale < 1100;
    const preview = edit && state.featurePreview && entries.find(e => e.object.id === state.featurePreview.id);
    for (const { object, center } of entries) {
      if (!visibleFeature(object, patternLayers)) continue;
      const selected = object.id === edit?.selected || preview?.object === object;
      const color = { accepted: '#5dffe3', pending: '#ffd45f', rejected: '#ff91a1' }[object.status];
      const cx = x(center[0]), cy = y(center[1]);
      const radius = compact ? 4 : 3;
      if (object.points.length > 1) {
        path(object.points, true);
        ctx.fillStyle = color + (selected ? '66' : '25');
        ctx.fill();
        ctx.strokeStyle = '#10171eca';
        ctx.lineWidth = selected ? 5 : dense ? 2 : 3.5;
        ctx.stroke();
        ctx.strokeStyle = selected ? '#ffffff' : color;
        ctx.lineWidth = selected ? 3 : dense ? 1 : 1.8;
        ctx.stroke();
      }
      // A square can hide the entire feature at overview zoom. Keep
      // centres for point counts, rejected marks and the active selection.
      if (object.points.length === 1 || object.status === 'rejected' || selected) {
        ctx.beginPath();
        if (object.status === 'pending') {
          ctx.rect(cx - radius, cy - radius, radius * 2, radius * 2);
        } else if (object.status === 'rejected') {
          ctx.moveTo(cx - 4, cy - 4); ctx.lineTo(cx + 4, cy + 4);
          ctx.moveTo(cx - 4, cy + 4); ctx.lineTo(cx + 4, cy - 4);
        } else ctx.arc(cx, cy, radius + 1, 0, 2 * Math.PI);
        ctx.strokeStyle = '#09171b';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = ctx.strokeStyle = color;
        ctx.lineWidth = 1.8;
        if (object.status === 'rejected') ctx.stroke();
        else ctx.fill();
      }
      if (selected) {
        ctx.beginPath();
        ctx.arc(cx, cy, 10, 0, 2 * Math.PI);
        ctx.lineWidth = 4; ctx.strokeStyle = '#0e1723'; ctx.stroke();
        ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
      }
      if (selected || patternLayers.numbers) {
        ctx.lineWidth = 3; ctx.strokeStyle = '#10171e';
        ctx.strokeText(String(object.id), cx + 7, cy - 8);
        ctx.fillStyle = selected ? '#fff' : color;
        ctx.fillText(String(object.id), cx + 7, cy - 8);
      }
    }
    if (preview && visibleFeature(preview.object, patternLayers)) {
      const { object, lengthMm, widthMm, areaMm2, center } = preview;
      const shape = object.shapeOverride ?? preview.shape;
      const title = '#' + object.id + ' · ' + t('pattern.' + (shape === 'unknown' ? 'otherShape' : shape));
      const lines = [title];
      if (lengthMm != null) {
        lines.push(lengthMm.toFixed(2) + ' × ' + widthMm.toFixed(2) + ' mm', areaMm2.toFixed(2) + ' mm²');
      }
      paintNote(ctx, lines, center, view, true);
    }
  }
  if (edit?.draft.length) {
    path(edit.draft, edit.draft.length >= 3);
    ctx.strokeStyle = '#12242e'; ctx.lineWidth = 4; ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    for (const [u, v] of edit.draft) {
      ctx.beginPath();
      ctx.arc(x(u), y(v), 4, 0, 2 * Math.PI);
      ctx.fillStyle = '#093d3b'; ctx.fill(); ctx.stroke();
    }
  }
  ctx.restore();
}
