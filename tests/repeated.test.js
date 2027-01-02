import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPatterns } from '../src/pattern/detect.js';
import { defaultSettings, newPattern, withDetections } from '../src/pattern/model.js';

const width=240, height=240;
const options={...defaultSettings,target:'lenticel',tone:'light'};
function field(single=false) {
  const data=new Uint8ClampedArray(width*height*4);
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const bright=(x%20-10)**2+(y%20-10)**2<=12 && (!single || x<20 && y<20);
    const v=bright ? 208 : 62;
    data.set([v,v,v,255],4*(y*width+x));
  }
  return {data,width,height};
}
test('compact repeated cores are reviewable, unique, and never accepted automatically',()=>{
  const result=detectPatterns(field(),30,options);
  const {objects}=withDetections(newPattern(options),result,width,height);
  assert.equal(objects.length,144);
  assert.ok(objects.every(o=>o.kind==='lenticel' && o.status==='pending'));
  assert.equal(new Set(objects.map(o=>o.points[0].join())).size,144);
});
test('isolated compact spots, wrong polarity, size and orientation do not get a repetition bonus',()=>{
  assert.equal(detectPatterns(field(true),30,options).objects.length,0);
  for (const change of [{target:'acrossLenticel'},{minMm:10},{tone:'dark'}])
    assert.equal(detectPatterns(field(),30,{...options,...change}).objects.length,0);
});
