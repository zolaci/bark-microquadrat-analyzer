import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPatterns } from '../src/pattern/detect.js';
import { newPattern, defaultSettings, withDetections, restorePatterns } from '../src/pattern/model.js';
import { patternResults } from '../src/pattern/results.js';

function analyze(target, level, tone='light', cm=20) {
  const width=240,height=200;
  const data = new Uint8ClampedArray(width*height*4);
  for (let i=0;i<width*height;i++) {
    const v=level(i%width,Math.floor(i/width));
    data.set([v,v,v,255],4*i);
  }
  const imageData={data,width,height}, settings={...defaultSettings,target,tone};
  const result=detectPatterns(imageData,cm,settings);
  const pattern=withDetections(newPattern(settings),result,width,height);
  const restored=restorePatterns(JSON.parse(JSON.stringify(pattern)),width,height,cm);
  assert.deepEqual(restored,pattern);
  return patternResults({imageInfo:{width,height},pxPerCm:cm,pattern:restored});
}

test('light and dark stripes have independent direction, coverage and width even at the frame',()=>{
  const level=x=>x>=40&&x<50 ? 190 : x>=150&&x<160 ? 50 : 120;
  for (const tone of ['light','dark']) {
    const {entries,summary}=analyze('stripe',level,tone);
    assert.equal(entries.length,1);
    assert.equal(entries[0].center[0]<100,tone==='light');
    assert.equal(summary.edgeCount,1);
    assert.equal(summary.stripeCount,1);
    assert.equal(summary.stripeDirectionDeg,90);
    assert.ok(summary.stripeWidthMm>3 && summary.stripeWidthMm<8);
    assert.ok(summary.coveragePct>3 && summary.coveragePct<7);
    assert.equal(summary.meanWidthMm,null);
  }
});

test('plate contours preserve notches and flag a plate cut by the left edge',()=>{
  const level=(x,y)=>x<80 && y>40 && y<150 && (x<40||y<85) ? 42:155;
  const {summary,entries}=analyze('plate',level,'dark');
  assert.equal(summary.plateCount,1);
  assert.ok(entries[0].edge);
  assert.ok(entries[0].solidity<0.92);
  assert.equal(entries[0].reportedShape,'unknown');
});

test('a visible seam separates adjacent scales at different assumed widths',()=>{
  const level=(x,y)=>x>60 && x<127 && x!==95 && y>64 && y<99 ? 190:105;
  for (const cm of [12,48]) {
    const {summary}=analyze('scale',level,'light',cm);
    assert.equal(summary.scaleCount,2);
    assert.equal(summary.edgeCount,0);
  }
});

test('adjacent flat pigmentation, broad shade and an isolated pale disk do not split into scales',()=>{
  for (const level of [
    (x,y)=>x>40 && x<200 && y>45 && y<155 ? (x<110 ? 185 : 125) : 130,
    (x,y)=>x>40 && x<200 && y>45 && y<155 ? 60 : 130,
    (x,y)=>(x-110)**2+(y-90)**2<40**2 ? 198 : 130,
  ]) {
    const {entries}=analyze('scale',level,'both');
    assert.equal(entries.length,0);
  }
});
