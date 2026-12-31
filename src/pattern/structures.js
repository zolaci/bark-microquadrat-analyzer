import { MAX_OBJECTS, MAX_VERTICES, validOutline } from './model.js';
import { shape } from './detectorShape.js';

// Follow the outside grid edges clockwise, keeping this four-connected
// component on the right. Keeping concavities avoids filling the space
// between adjacent plates. A boundary pixel reaches x=0/w or y=0/h.
function trace(labels, seed, id, w, h, count) {
  const owns = (x,y) => x>=0 && y>=0 && x<w && y<h && labels[y*w+x]===id;
  const dx=[1,0,-1,0], dy=[0,1,0,-1];
  const sx=seed%w, sy=Math.floor(seed/w);
  let x=sx, y=sy, dir=0;
  const points=[[x,y]];
  for (let steps=0; steps<=4*count; steps++) {
    x+=dx[dir]; y+=dy[dir];
    if (x===sx && y===sy) break;
    const rx=x+(dx[dir]-dy[dir]-1)/2, ry=y+(dy[dir]+dx[dir]-1)/2;
    const turn = !owns(rx,ry) ? 1 : owns(rx+dy[dir],ry-dx[dir]) ? 3 : 0;
    if (turn) {
      points.push([x,y]);
      dir=(dir+turn)%4;
    }
    if (points.length>65536) return null;
  }
  if (x!==sx || y!==sy) return null;
  // Preserve all frame contacts when simplifying the stepped boundary.
  const selected = new Set([0]);
  for (let axis=0; axis<2; axis++) for (const edge of [0,axis ? h : w]) {
    const first=points.findIndex(p => p[axis]===edge);
    if (first>=0) {
      selected.add(first);
      for (let i=points.length-1;i>=first;i--) if (points[i][axis]===edge) { selected.add(i); break; }
    }
  }
  const slots=Math.min(points.length, MAX_VERTICES-selected.size);
  for (let i=0;i<slots;i++) selected.add(Math.floor(i*points.length/slots));
  const result=[...selected].sort((a,b)=>a-b).map(i=>points[i]);
  return validOutline(result,w,h) ? result : null;
}

function takeRegion(labels,queue,seed,id,w) {
  const value=labels[seed];
  let n=1;
  queue[0]=seed;
  labels[seed]=id;
  for (let j=0;j<n;j++) {
    const p=queue[j];
    for (const q of [p-w,p+w,p%w ? p-1 : -1,(p+1)%w ? p+1 : -1]) {
      if (labels[q]!==value) continue;
      labels[q]=id;
      queue[n++]=q;
    }
  }
  return n;
}

// Smoothing is relative to the sampled frame. The user chooses morphology,
// never a centimetre threshold that turns a plate into a scale.
export function structureSearch(image, mean, mask, config) {
  const {width:w,height:h,included,eligible}=image;
  const {target,tone,sensitivity,axisDeg}=config;
  const stripe=target==='stripe', plate=target==='plate';
  const unit=Math.min(w,h)/500;
  const fine=Math.max(1,Math.round((stripe ? 4 : plate ? 3 : 2.5)*unit));
  const outer=Math.max(fine+2,Math.round((stripe ? 36 : 17)*unit));
  const threshold=(stripe ? 9 : plate ? 22 : 15)*(1.5-sensitivity/100);
  let median=0;
  if (plate) {
    const hist=new Uint32Array(256);
    for (let p=0;p<mask.length;p++) if (included(p)) hist[Math.round(mean(p%w,Math.floor(p/w),fine))]++;
    let rank=image.sizePx/2;
    while (median<255 && (rank-=hist[median])>0) median++;
  }
  for (let y=0,p=0;y<h;y++) for (let x=0;x<w;x++,p++) {
    if (!included(p)) continue;
    const level=mean(x,y,fine);
    const delta=level-(plate ? median : mean(x,y,outer));
    if ((delta>0 && tone==='dark') || (delta<0 && tone==='light')) continue;
    if (Math.abs(delta)<threshold) continue;
    // Keep an intervening seam even when two scale faces have the same tone.
    if (!stripe && !plate && Math.sign(delta)*(mean(x,y,0)-level)<-threshold) continue;
    mask[p]=delta>0 ? 1 : 2;
  }
  const queue=new Int32Array(w*h), features=[];
  const minArea=Math.max(12,unit*unit*(plate ? 550 : stripe ? 140 : 80));
  for (let p=0;p<mask.length;p++) {
    if (mask[p]<=0) continue;
    const sign=mask[p]===1 ? 1 : -1;
    const count=takeRegion(mask,queue,p,-p-1,w);
    if (count<minArea || count>image.sizePx*0.68) continue;
    const points=trace(mask,p,-p-1,w,h,count);
    if (!points) continue;
    const f=shape(points);
    if (!f || !eligible(f.x,f.y) || f.area>1.3*count || f.area<0.7*count) continue;
    if (stripe) {
      if (f.aspect<3 || f.major<h*0.14 ||
          Math.abs(Math.cos(f.angle-axisDeg*Math.PI/180))>0.55) continue;
      // A single edge creates a spurious parallel stripe of opposite
      // polarity in the local residual. Require both flanks to support it.
      const c=Math.cos(f.angle), s=Math.sin(f.angle);
      const support=[0,0], samples=[0,0];
      for (let k=-3;k<=3;k++) {
        const x=f.x+c*f.major*k/9, y=f.y+s*f.major*k/9;
        if (!eligible(x,y)) continue;
        const level=mean(Math.floor(x),Math.floor(y),fine);
        for (let j=0;j<2;j++) {
          const d=(j ? 1 : -1)*f.minor*0.85;
          const i=Math.floor(x-d*s), b=Math.floor(y+d*c);
          if (!eligible(i,b)) continue;
          support[j]+=sign*(level-mean(i,b,fine));
          samples[j]++;
        }
      }
      if (support.some((v,j) => samples[j] && v < threshold*samples[j]*0.55)) continue;
    } else if (f.aspect>5 || f.fill<0.24) continue;
    let level=0,contrast=0,peak=0;
    for (let j=0;j<count;j++) {
      const q=queue[j], x=q%w, y=Math.floor(q/w);
      const v=mean(x,y,fine);
      level+=v;
      const difference = Math.abs(v-(plate ? median : mean(x,y,outer)));
      contrast+=difference;
      peak=Math.max(peak,difference);
    }
    // A broad scale needs at least one well-supported core. Reject
    // residual flecks of fine grain on otherwise even surfaces.
    if (!stripe && !plate && peak < 2.25*threshold) continue;
    f.level=level/count;
    f.contrast=contrast/count;
    f.score=Math.min(1,0.44+0.12*f.fill+0.15*f.contrast/threshold);
    features.push({...f,points,sign,kind:target});
    if (features.length>=4*MAX_OBJECTS) break;
  }
  return features;
}
