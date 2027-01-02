import { flood, outline } from './detectorShape.js';
import { MAX_OBJECTS } from './model.js';

// Small pale structures often have a compact core and an irregular flaky
// rim. Test the core separately, but only in a field with repeated rows.
export function repeatedCores(image, mean, mask, px, config, appearance) {
  const { width:w, height:h, data, included } = image;
  const { target, tone, axisDeg, sensitivity } = config;
  if (tone==='dark' || !['lenticel','acrossLenticel','mixed'].includes(target) ||
      image.restricted || px<2 || px>5 || Math.min(w,h)<25*px) return null;
  const outer=Math.round(3*px), inner=Math.max(1,Math.round(px*.3));
  const axis=axisDeg*Math.PI/180, c=Math.cos(axis), s=Math.sin(axis);
  const histogram=new Uint32Array(256);
  let dark=0, pale=0, sampled=0;
  mask.fill(0);
  for (let y=1;y<h-1;y++) for (let x=1,p=y*w+1;x<w-1;x++,p++) {
    if (!included(p)) continue;
    const bg=mean(x,y,outer);
    if (bg<102) dark++;
    if (bg>145) continue;
    const excess=Math.max(0,Math.round(mean(x,y,inner)-bg));
    histogram[excess]++;
    sampled++;
    if (data[4*p+1]>data[4*p]+12 || data[4*p+2]>data[4*p]+18) continue;
    mask[p]=excess;
  }
  if (dark<image.sizePx*.20) return null;
  // Half of the upper-tail response trims the soft rim on high contrast
  // bark and leaves dimmer but still well separated rows intact.
  let peak=255, tail=.05*sampled;
  while (peak && (tail-=histogram[peak])>0) peak--;
  const cutoff=Math.max(28,.5*peak) + .12*(50-sensitivity);
  for (let p=0;p<mask.length;p++) {
    mask[p]=Number(mask[p]>=cutoff);
    pale+=mask[p];
  }
  if (pale<image.sizePx*.025 || pale>image.sizePx*.29) return null;
  const left=new Int32Array(h), right=new Int32Array(h), spots=[];
  for (let p=w+1;p<mask.length-w;p++) {
    if (mask[p]!==1) continue;
    const {x0,x1,y0,y1,count}=flood(mask,w,p,1);
    if (count<Math.max(6,1.25*px*px) || Math.max(x1-x0,y1-y0)>px*6 ||
        x0<=1 || y0<=1 || x1>=w-2 || y1>=h-2) continue;
    const f=outline(mask,p,w,left,right,y0,y1,mean,1,-Infinity);
    if (!f || f.minor<.8*px || f.major>6*px || f.solidity<.62 || f.aspect>3 ||
        !appearance(f,image,mean,1) || f.contrast<38 || f.rim<.80 || f.contrast<f.texture) continue;
    spots.push(f);
    if (spots.length>4*MAX_OBJECTS) return null;
  }
  // Require another similarly sized mark in the same column. A lone
  // highlight or a large light flake cannot establish a recurring pattern.
  const repeated=spots.filter(f=>spots.some(g=>{
    const dx=g.x-f.x, dy=g.y-f.y;
    const along=Math.abs(dy*c-dx*s);
    return along>=2*px && along<=9*px && Math.abs(dx*c+dy*s)<1.6*px &&
      Math.max(g.major,f.major)<2.1*Math.min(g.major,f.major);
  }));
  const cells=new Set(repeated.map(f=>Math.floor(5*f.x/w)+5*Math.floor(5*f.y/h)));
  if (repeated.length<25 || cells.size<6) return null;
  // Test persistence of a dark, neutral surround along the local axis.
  // Bright sky and green foliage can both contain compact, high-contrast
  // spots but typically do not share that surround.
  function supported(f) {
    let count=0, good=0;
    for (let j=-3;j<=3;j++) {
      const x=Math.floor(f.x-s*j*outer), y=Math.floor(f.y+c*j*outer);
      if (!image.eligible(x,y)) continue;
      count++;
      let green=0, samples=0;
      for (let dx=-inner*2;dx<=inner*2;dx+=inner) {
        if (!image.eligible(x+dx,y)) continue;
        const p=4*(y*w+x+dx);
        green+=data[p+1]-data[p];
        samples++;
      }
      if (green<8*samples && mean(x,y,outer)<137) good++;
    }
    return good>=count*.6;
  }
  const features=[];
  for (const f of repeated) {
    if (!supported(f)) continue;
    if (target==='acrossLenticel' && (f.aspect<1.15 || Math.abs(Math.sin(f.angle-axis))>.55)) continue;
    f.kind='lenticel';
    f.score=.33*f.rim+.24*f.solidity+.28*Math.min(1,f.contrast/75);
    features.push(f);
  }
  return {features, supported};
}
