import { pyRound } from '../pipeline/analysis_v50.js';

const labelOffset = 9;
export const shortLabel = r => r.cls[0].toUpperCase() + '-' + r.kind + r.id;
export const longLabel = r => r.label || (r.cls === 'ridge' ? 'Ridge' : 'Fissure') + ' ' + r.kind + ' #' + r.id;
export const blocksHover = mode => ['DRAW_POLYLINE', 'CROP_DRAG', 'EDIT_POINTS', 'ADD_DEPTH'].includes(mode);

export function findHoveredVx(records, x, y, scale) {
  let nearest = null, best = 20;
  records.forEach((rec, i) => {
    for (const [px, py] of rec.points) {
      const distance = Math.hypot(px - x, py - y) * scale;
      if (distance < best) {
        nearest = i;
        best = distance;
      }
    }
  });
  return nearest;
}

export function buildVxDrawCommands(records, show, hover, {scale, panX, panY}, png = false, label = longLabel) {
  const commands = [];
  if (png) hover = null;
  const project = ([x,y]) => [x * scale + panX, y * scale + panY];
  function draw(rec, active) {
    const color = rec.kind === 'V' ? '#ffea00' : '#18ffff';
    const width = active ? 7 : 4;
    for (const arm of rec.arms) {
      if (arm.length < 2) continue;
      const points = arm.map(project).map(p => png ? p.map(Math.trunc) : p);
      commands.push({type:'line', points, color:'white', width:width+3},
                    {type:'line', points, color, width});
    }
    const points = rec.points.map(project);
    for (const [x,y] of points) {
      commands.push({type:'circle', x:png ? pyRound(x) : x, y:png ? pyRound(y) : y,
        radius:active ? 7 : 5, color, width:png ? 1 : 2});
    }
    if (active) {
      const mean = axis => points.reduce((sum,p) => sum+p[axis], 0) / points.length;
      const x = mean(0)+10, y = mean(1)-28, text = label(rec);
      commands.push({type:'box', x, y, w:7*text.length+6, h:20, color:'#263238', stroke:color, width:1},
        {type:'text', x:x+3, y:y+10, text, color, size:9});
    } else {
      const [x,y] = points[0];
      commands.push({type:'text', x:png ? pyRound(x)+8 : x+labelOffset, y:png ? pyRound(y)-8 : y-labelOffset,
        text:shortLabel(rec), color, size:8});
    }
  }
  if (show) records.forEach((rec,i) => { if (i !== hover) draw(rec,false); });
  if (records[hover]) draw(records[hover],true);
  return commands;
}

export function paintVx(ctx, commands, largeLabels = false) {
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const w = largeLabels && ctx.canvas.clientWidth, h = largeLabels && ctx.canvas.clientHeight;
  for (const c of commands) {
    ctx.fillStyle = c.color;
    ctx.lineWidth = c.width ?? 1;
    ctx.beginPath();
    switch (c.type) {
      case 'line':
        ctx.strokeStyle = c.color;
        ctx.moveTo(...c.points[0]);
        for (const p of c.points.slice(1)) ctx.lineTo(...p);
        ctx.stroke();
        break;
      case 'circle':
        ctx.strokeStyle = 'white';
        ctx.arc(c.x,c.y,c.radius,0,2*Math.PI);
        ctx.fill();
        ctx.stroke();
        break;
      case 'box':
        ctx.strokeStyle = c.stroke;
        ctx.fillRect(c.x,c.y,c.w,c.h);
        ctx.strokeRect(c.x,c.y,c.w,c.h);
        break;
      case 'text': {
        let {x, y} = c;
        ctx.font = 'bold ' + (largeLabels ? 16 : c.size) + 'px sans-serif';
        if (largeLabels) {
          // Flip short labels inwards near a phone viewport edge.
          const px = x - labelOffset, py = y + labelOffset;
          if (px < 0 || px > w || py < 0 || py > h) break;
          const width = ctx.measureText(c.text).width;
          if (x + width + 2 > w) x = px - labelOffset - width;
          if (y < 12) y = py + 12;
          ctx.strokeStyle = '#091923';
          ctx.lineWidth = 4;
          ctx.strokeText(c.text, x, y);
        }
        ctx.fillText(c.text,x,y);
        break;
      }
    }
  }
  ctx.restore();
}
