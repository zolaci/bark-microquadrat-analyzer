import { flood, outline } from './detectorShape.js';
import { MAX_OBJECTS } from './model.js';

// A projection can have a bright face and a shaded face. Group their
// support before fitting the outline. Require both faces, a compact
// footprint and a darker/lighter pair separated across the object.
// This is an appearance cue only. No height is inferred from intensity.
export function reliefCandidates(image, mean, mask, px, settings) {
  const { width: w, height: h, included, eligible } = image;
  const knobs = settings.target === 'knob';
  const radius = Math.max(1, Math.round(px * (knobs ? 0.3 : 0.32)));
  const outer = Math.max(6, Math.round(px*(knobs ? 6 : 12)));
  const threshold = (knobs ? 28 : 32) * (1.5-settings.sensitivity/100);
  const left = new Int32Array(h), right = new Int32Array(h);
  const list = [];
  for (let y=1; y<h-1; y++) for (let x=1; x<w-1; x++) {
    const i = y*w+x;
    const d = included(i) ? mean(x,y,radius)-mean(x,y,outer) : 0;
    mask[i] = knobs ? +(Math.abs(d) >= threshold ||
      (included(i) && Math.abs(mean(x,y,0)-mean(x,y,outer)) >= 1.65*threshold))
      : d <= -threshold && settings.tone !== 'light' ? 1
      : d >= threshold && settings.tone !== 'dark' ? 2 : 0;
  }
  for (let p=w+1; p<mask.length-w; p++) {
    const tone = mask[p];
    if (tone < 1) continue;
    const { count, y0, y1, x0, x1 } = flood(mask,w,p,tone);
    if (count < Math.max(16, px*px*1.5) || x0 <= 1 || x1 >= w-2 || y0 <= 1 || y1 >= h-2) continue;
    const f = outline(mask,p,w,left,right,y0,y1,mean,1,-Infinity);
    if (!f || !eligible(f.x,f.y) || f.solidity < (knobs ? 0.53 : 0.64) ||
        f.minor < 4 || f.aspect > (knobs ? 1.85 : 4.5)) continue;
    const level = mean(Math.floor(f.x),Math.floor(f.y),outer);
    let bright = 0, dx = 0, dy = 0, contrast = 0;
    for (let i=p; i>0; i=-mask[i]) {
      const x = i%w, y = Math.floor(i/w), d = mean(x,y,0)-level;
      contrast += Math.abs(d);
      if (d>0) bright++;
      dx += (x-f.x)*Math.sign(d);
      dy += (y-f.y)*Math.sign(d);
    }
    const balance = Math.min(bright,count-bright)/count;
    if (knobs && (balance < 0.16 || Math.hypot(dx,dy) < 0.10*count*f.minor)) continue;
    if (!knobs && (balance > 0.18 || f.fill > 0.9)) continue;
    f.contrast = contrast/count;
    f.level = level;
    f.sign = bright > count/2 ? 1 : -1;
    f.kind = knobs ? 'knob' : 'lenticel';
    f.score = Math.min(1, 0.29 + 0.28*f.solidity + Math.min(0.39,f.contrast/150));
    list.push(f);
    if (list.length >= 4*MAX_OBJECTS) break;
  }
  return list;
}
