// Optional refinement for rectified photographs. Distances are in the
// image plane. Shading provides evidence of boundaries, never depth.
export function joinSupportedGaps(mask, green, w, h, px) {
  const max = Math.min(24, Math.round(1.25*px));
  if (max < 1) return 0;
  const before = mask.slice();
  const arm = Math.max(2, max);
  const flank = Math.max(2, Math.round(px*1.6));
  let added = 0;
  // Follow continuous arms on both sides. A one-pixel intersection
  // with a parallel groove is insufficient. New joins cannot seed others.
  for (const vertical of [true,false]) {
    const stride = vertical ? w : 1, cross = vertical ? 1 : w;
    const length = vertical ? h : w, rows = vertical ? w : h;
    for (let j=flank; j<rows-flank; j++) {
      let run = 0;
      for (let i=0, p=j*cross; i<length; i++, p+=stride) {
        if (before[p]) { run++; continue; }
        const previous = run;
        run = 0;
        if (previous < arm || i+arm >= length) continue;
        let gap = 0;
        while (gap <= max && i+gap < length && !before[p+gap*stride]) gap++;
        if (gap > max || i+gap+arm > length) continue;
        let ok = true;
        for (let k=0; k<arm; k++) if (!before[p+(gap+k)*stride]) { ok = false; break; }
        if (!ok) continue;
        for (let k=0; k<gap; k++) {
          const q = p+k*stride;
          const ridge = Math.min(green[q-flank*cross], green[q+flank*cross]);
          if (green[q]+10 > ridge || green[q] > 0.88*ridge) { ok=false; break; }
        }
        if (ok) for (let k=0; k<gap; k++) {
          const q = p+k*stride;
          if (!mask[q]) added++;
          mask[q] = 255;
        }
      }
    }
  }
  return added;
}

export function refineChannels(cv, image, fused, px, light, mixed) {
  const {width:w, height:h, data} = image;
  const channel = new cv.Mat(h,w,cv.CV_8UC1), local = new cv.Mat(), background = new cv.Mat();
  const size = n => Math.min(511, Math.max(1, Math.round(px*n)|1));
  try {
    let count = 0;
    for (const v of fused.data) if (v) count++;
    const pale = light && count > 0.5*w*h;
    // On broad light surfaces use sustained local yellow-brown contrast
    // instead of labelling the entire bright surface as a channel.
    if (pale) {
      const chroma = channel.data;
      for (let i=0; i<chroma.length; i++) chroma[i]=Math.max(0,data[4*i]-data[4*i+2]);
      cv.blur(channel,local,new cv.Size(size(1.1),size(3.2)));
      cv.blur(channel,background,new cv.Size(size(13),size(4)));
      const a = local.data, b = background.data, mask = fused.data;
      for (let i=0; i<a.length; i++) mask[i] = a[i] >= 26 && a[i] >= b[i]+8 ? 255 : 0;
      return;
    }
    if (light) return;
    const pixels = channel.data;
    for (let i=0; i<pixels.length; i++) pixels[i]=data[4*i+1];
    cv.blur(channel,local,new cv.Size(size(0.45),size(0.55)));
    cv.blur(channel,background,new cv.Size(size(10),size(4)));
    const a=local.data, b=background.data, mask=fused.data;
    // On a pervasive warm cast, demand a local shadow as well as hue.
    if (mixed && count > 0.3*w*h) {
      for (let i=0; i<a.length; i++) if (a[i] > 0.85*b[i]) mask[i]=0;
    }
    joinSupportedGaps(mask,channel.data,w,h,px);
  } finally {
    channel.delete(); local.delete(); background.delete();
  }
}

// Distinguish sustained mid-tone flanks from the brightest crowns.
// Keep all channels disjoint from both classes.
export function refineWalls(cv, image, fissure, ridge, side, px) {
  const {width:w,height:h,data}=image;
  const raw=new cv.Mat(h,w,cv.CV_8UC1), smooth=new cv.Mat();
  try {
    const levels=raw.data;
    for (let i=0;i<levels.length;i++) levels[i]=data[4*i+1];
    const d=Math.min(255,Math.round(px*1.5)|1);
    cv.blur(raw,smooth,new cv.Size(d,d));
    const a=smooth.data, bins=new Uint32Array(256);
    let n=0;
    for (let i=0;i<a.length;i++) if (!fissure[i]) { bins[a[i]]++; n++; }
    let top=255, tail=n*.1;
    while (top>0 && (tail-=bins[top])>0) top--;
    for (let i=0;i<a.length;i++) {
      if (fissure[i]) continue;
      if (a[i] < top*0.88) { ridge[i]=0; side[i]=255; }
      else if (a[i] >= top*0.96) { ridge[i]=255; side[i]=0; }
    }
  } finally { raw.delete(); smooth.delete(); }
}
