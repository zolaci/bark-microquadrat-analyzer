// Work only on calibrated, upright fields. Do not infer relief from colour
// alone or allow a newly inferred arm to seed another arm.
const odd = n => Math.min(511, Math.max(1, Math.round(n) | 1));

function components(cv, binary, visit) {
  const labels = new cv.Mat(), stats = new cv.Mat(), centres = new cv.Mat();
  try {
    const n = cv.connectedComponentsWithStats(binary, labels, stats, centres, 8, cv.CV_32S);
    return visit(n, labels.data32S, stats.data32S);
  } finally {
    labels.delete(); stats.delete(); centres.delete();
  }
}

// Broad pale surfaces can dominate the ordinary Light mask. Look for
// sustained *excess* yellow within that field, preserving weaker continuations
// only in the same elongated component as a high-contrast core.
export function warmChannels(cv, image, mask, px) {
  const {width:w, height:h, data} = image;
  if (px < 3 || Math.min(w,h) < 15*px || cv.countNonZero(mask) < w*h*0.25) return false;
  const band = new cv.Mat(h,w,cv.CV_8UC1), local = new cv.Mat(), bg = new cv.Mat();
  try {
    const colour = new Uint8Array(w*h);
    let warm = 0;
    for (let i=0; i<w*h; i++) {
      const r=data[4*i], g=data[4*i+1], b=data[4*i+2];
      colour[i] = r-b>85 ? 0 : Math.max(0, Math.min(r-b, 2*(g-b)+12));
      if (colour[i] >= 15) warm++;
    }
    if (warm < 0.25*w*h) return false;
    band.data.set(colour);
    cv.blur(band,local,new cv.Size(odd(1.1*px),odd(3*px)));
    cv.blur(band,bg,new cv.Size(odd(12.5*px),odd(4.2*px)));
    const a=local.data, b=bg.data;
    for (let i=0; i<w*h; i++) {
      const delta=a[i]-b[i];
      colour[i] = a[i]>=20 && delta>=4 ? 255 : 0;
      a[i] = a[i]>=26 && delta>=9 ? 1 : 0;
    }
    band.data.set(colour);
    const kernel=cv.getStructuringElement(cv.MORPH_RECT,new cv.Size(odd(.3*px),odd(3*px)));
    try { cv.morphologyEx(band,band,cv.MORPH_CLOSE,kernel); }
    finally { kernel.delete(); }
    return components(cv,band,(n,labels,stats) => {
      const core=new Uint32Array(n), seeds=local.data;
      for (let i=0; i<labels.length; i++) core[labels[i]]+=seeds[i];
      let area=0, long=0;
      core[0]=0;
      for (let k=1; k<n; k++) {
        const width=stats[5*k+2], height=stats[5*k+3], size=stats[5*k+4];
        if (core[k]<1.5*px*px || height<4*px || height<1.4*width || size/height>5*px) core[k]=0;
        if (core[k]) {
          area+=size;
          if (height>10*px) long++;
        }
      }
      if (long<2 || area<0.015*w*h || area>0.3*w*h) return false;
      const out=mask.data;
      for (let i=0; i<labels.length; i++) out[i]=core[labels[i]] ? 255 : 0;
      return true;
    });
  } finally { band.delete(); local.delete(); bg.delete(); }
}

// A sparse set of longitudinal grooves is a prerequisite. On a continuous
// dark wall or densely fissured relief, keep the existing partition.
function axialField(cv, mat, px) {
  const {rows:h, cols:w, data} = mat, d=Math.round(3*px);
  const fraction = cv.countNonZero(mat)/(w*h);
  if (fraction < .015 || fraction > .15) return false;
  let across=0, along=0;
  for (let y=0;y<h-d;y++) for (let i=y*w;i<(y+1)*w-d;i++) {
    if (data[i]!==data[i+d]) across++;
    if (data[i]!==data[i+w*d]) along++;
  }
  if (across<1.65*along) return false;
  return components(cv,mat,(n,_,stats) => {
    let count=0;
    for (let k=1;k<n;k++) {
      const length=stats[5*k+3];
      if (length>6*px && length>2*stats[5*k+2]) count++;
    }
    return count>=4;
  });
}

// After smoothing, test a narrow valley between two brighter banks. A
// supported range of slopes tolerates slanted fissures. Never project a
// straight line across weak evidence or a gap to the nearest trunk groove.
export function recoverCrosscuts(cv, image, mask, px) {
  const {width:w,height:h,data}=image;
  if (px<3 || Math.min(w,h)<20*px) return false;
  const candidate=cv.matFromArray(h,w,cv.CV_8UC1,mask);
  try {
    if (!axialField(cv,candidate,px)) return false;
    const channel=candidate.data;
    for (let i=0;i<mask.length;i++) channel[i]=data[i*4+1];
    cv.blur(candidate,candidate,new cv.Size(odd(.55*px),odd(.35*px)));
    const green=candidate.data, bank=Math.round(.9*px), arm=Math.round(1.3*px);
    const trough=new Uint8Array(mask.length), support=new Uint8Array(mask.length);
    for (let y=bank;y<h-bank;y++) for (let p=y*w+bank;p<(y+1)*w-bank;p++) {
      const v=green[p], drop=Math.min(green[p-bank*w],green[p+bank*w])-v;
      if (drop>=Math.max(9,v*.07)) trough[p]=drop>=Math.max(16,v*.14) ? 2 : 1;
    }
    const directions=[-.4,-.2,0,.2,.4].map(slope=>({slope, offsets:Array.from({length:17},(_,j)=>{
      const x=Math.round(arm*(j-8)/8);
      return x+w*Math.round(slope*x);
    })}));
    const range=Math.max(1,Math.round(px*.14))*w;
    for (let y=arm;y<h-arm;y++) for (let p=y*w+arm;p<(y+1)*w-arm;p++) {
      if (!trough[p]) continue;
      for (const {slope,offsets} of directions) {
        let hits=0, strong=0, lo=255, hi=0;
        for (const offset of offsets) {
          const q=p+offset;
          if (trough[q] || trough[q-range] || trough[q+range]) hits++;
          if (trough[q]===2) strong++;
          if (trough[q] && !mask[q]) { lo=Math.min(lo,green[q]); hi=Math.max(hi,green[q]); }
        }
        // Exclude uniform painted bands. Only retain actual trough pixels.
        if (hits<13 || strong<6 || hi-lo<14) continue;
        for (let x=-arm;x<=arm;x++) {
          const q=p+x+w*Math.round(x*slope);
          if (trough[q]) support[q]=255;
        }
      }
    }
    // A transverse crack can reach a groove lost to the minimum-area
    // filter. Test for a sustained axial trough independently at its end.
    const junction=(x,y)=>{
      const reach=Math.round(1.6*px);
      if (x<reach+bank || x>=w-reach-bank || y<2*bank || y>=h-2*bank) return false;
      for (let i=x-reach;i<=x+reach;i++) {
        let hits=0;
        for (let j=y-2*bank;j<=y+2*bank;j++) {
          const p=j*w+i;
          if (Math.min(luminance[p-bank],luminance[p+bank])-luminance[p]>=22) hits++;
        }
        if (hits>=2*bank) return true;
      }
      return false;
    };
    for (let p=0;p<support.length;p++) if (support[p]) {
      trough[p]=Math.max(0,Math.min(green[p-bank*w],green[p+bank*w])-green[p]);
    } else trough[p]=0;
    const luminance=green.slice();
    candidate.data.set(support);
    const kernel=cv.getStructuringElement(cv.MORPH_RECT,new cv.Size(odd(.55*px),odd(.25*px)));
    try { cv.morphologyEx(candidate,candidate,cv.MORPH_CLOSE,kernel); }
    finally { kernel.delete(); }
    const arms=components(cv,candidate,(n,labels,stats)=>{
      const attached=new Uint8Array(n), deep=new Uint32Array(n);
      for (let p=0;p<labels.length;p++) {
        if (trough[p]>=42) deep[labels[p]]++;
        if (labels[p] && (mask[p] || mask[p-1] || mask[p+1] || mask[p-w] || mask[p+w])) attached[labels[p]]=1;
      }
      attached[0]=0;
      for (let k=1;k<n;k++) {
        const width=stats[5*k+2], height=stats[5*k+3];
        if (width<2.3*px || width<1.6*height || width>25*px || deep[k]<width*.25) {
          attached[k]=0;
        } else if (!attached[k] && width>=4*px && width>=2.6*height && deep[k]>=width*1.1) {
          const x=stats[5*k], y=stats[5*k+1]+(height>>1);
          if (junction(x,y) || junction(x+width-1,y)) attached[k]=1;
        }
      }
      const pixels=new Uint8Array(mask.length);
      for (let p=0;p<labels.length;p++) if (attached[labels[p]]) pixels[p]=255;
      return pixels;
    });
    // For detached crosscuts, require a continuous groove at the junction.
    // Reconstruct just that supported portion before the final area test.
    const vertical=candidate.data;
    vertical.fill(0);
    for (let y=bank;y<h-bank;y++) for (let p=y*w+bank;p<(y+1)*w-bank;p++) {
      if (Math.min(luminance[p-bank],luminance[p+bank])-luminance[p]>=26) vertical[p]=255;
    }
    const bar=cv.getStructuringElement(cv.MORPH_RECT,new cv.Size(1,odd(1.3*px)));
    try {
      cv.morphologyEx(candidate,candidate,cv.MORPH_CLOSE,bar);
      cv.morphologyEx(candidate,candidate,cv.MORPH_OPEN,bar);
    } finally { bar.delete(); }
    return components(cv,candidate,(n,labels,stats)=>{
      const join=new Uint8Array(n);
      for (let p=w;p<labels.length-w;p++) {
        const k=labels[p];
        if (k && stats[5*k+3]>4*px && stats[5*k+3]>2*stats[5*k+2] &&
            (arms[p] || arms[p+1] || arms[p-1])) join[k]=1;
      }
      let added=0;
      for (let p=0;p<labels.length;p++) if (!mask[p] && (arms[p] || join[labels[p]])) {
        mask[p]=255;
        added++;
      }
      return added>0;
    });
  } finally { candidate.delete(); }
}
