import test from 'node:test';
import assert from 'node:assert/strict';
import rawCv from '@techstark/opencv-js';
import { waitForOpenCV } from '../src/algorithms/opencvLoader.js';
import { recoverCrosscuts, warmChannels } from '../js/v53/relief.js';

const { cv } = await waitForOpenCV(rawCv);
const width=320, height=240, px=4;
function scene(rgb) {
  const data=new Uint8ClampedArray(width*height*4);
  for (let y=0,i=0;y<height;y++) for (let x=0;x<width;x++,i+=4)
    data.set([...rgb(x,y),255],i);
  return {width,height,data};
}

test('crosscut needs banks, variation and a junction in an axial field',()=>{
  const mask=new Uint8Array(width*height);
  const image=scene((x,y)=>{
    let v=175;
    if (x%64<6 && x>10 && y>15 && y<225) {
      mask[y*width+x]=255;
      v=42;
    } else if (x>=64 && x<=128) {
      if (Math.abs(y-50)<=1 || y<=1) v=40+(x%12)*4;
      if (Math.abs(y-85)<=1) v=45; // uniform stripe
      if (y>=110 && y<140) v=65; // broad shadow
      if (y>=175) v=110; // step edge between faces
    }
    return [v,v,v];
  });
  const old=mask.slice();
  assert.ok(recoverCrosscuts(cv,image,mask,px));
  for (const x of [70,90,110,125]) {
    assert.equal(mask[50*width+x],255);
    for (const y of [0,1,85,110,125,139,175]) assert.equal(mask[y*width+x],0);
  }
  assert.ok(old.every((v,p)=>!v || mask[p]));
  mask.fill(0);
  assert.equal(recoverCrosscuts(cv,image,mask,px),false);
});

test('Light rescue requires elongated local warm cores and rejects broad warm faces',()=>{
  const mask=new cv.Mat(height,width,cv.CV_8UC1,new cv.Scalar(255));
  try {
    const plain=scene(()=>[160,150,140]);
    assert.equal(warmChannels(cv,plain,mask,px),false);
    assert.ok(mask.data.every(Boolean));
    const streaks=scene((x,y)=>x%80<10 && x>25 && y>20 && y<215 ? [196,174,132] : [160,150,140]);
    assert.ok(warmChannels(cv,streaks,mask,px));
    for (const x of [85,165,245]) for (let y=30;y<200;y++) {
      assert.equal(mask.data[y*width+x],255);
      assert.equal(mask.data[y*width+x+30],0);
    }
  } finally { mask.delete(); }
});
