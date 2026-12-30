import test from 'node:test';
import assert from 'node:assert/strict';
import rawCv from '@techstark/opencv-js';
import {waitForOpenCV} from '../src/algorithms/opencvLoader.js';
import {computeRectificationGeometry} from '../src/algorithms/rectification.js';
import {nearestDepth} from '../src/image/annotations.js';
import {inspectPatch} from '../src/ui/patch.js';
import {Batch,inventory} from '../src/io/batch.js';
import {linkColour} from '../js/v53/colour.js';
import {pyRound} from '../js/pipeline/analysis_v50.js';
import {topAreaMask} from '../js/algorithms/area_rules.js';
import {combinedMasks, recoverLightBands} from '../js/v53/combined.js';
import {runV53} from '../js/v53/analysis.js';
import {checkDimensions,checkScale} from '../src/algorithms/limits.js';

const {cv} = await waitForOpenCV(rawCv);

test('a fresh worker keeps all four regions across a WASM heap expansion', () => {
  const width = 2304;
  const data = new Uint8ClampedArray(width * width * 4);
  for (let y=0; y<width; y++) {
    for (let x=0; x<width; x++) {
      const u=x/width, v=y/width;
      const red = Math.abs(u-v)<0.035 || (v>0.52 && v<0.91 &&
        (Math.abs(u-.1)<.025 || Math.abs(u-.24)<.025 || Math.abs(u-.38)<.025));
      const i = 4*(y*width+x);
      data[i]=red?135:140;
      data[i+1]=red?65:140;
      data[i+2]=red?35:140;
      data[i+3]=255;
    }
  }
  const input = {width,height:width,data};
  const params = {pxPerCm:width/10,kernelCm:.05,minAreaCm2:.15,minLineLengthCm:.05,
    analyzeSides:false,fissureTone:'Reddish-brown',snapshot:{width,height:width}};
  const a = runV53(cv,input,params);
  assert.equal(a.status,'ok');
  assert.equal(a.fissureMetrics.length,4);
  assert.ok(Math.abs(a.network.length - 26.64348398)<1e-6);
  assert.equal(a.intermediateMasks,null);
});

test('directional closing never alters the original colour seed', () => {
  const seed = cv.Mat.zeros(30,30,cv.CV_8U);
  const mark = n => (n>=9 && n<=13) || (n>=17 && n<=21);
  for (let i=0;i<900;i++) if (mark(i%30) && mark(Math.floor(i/30))) seed.data[i]=255;
  const result = linkColour(cv,seed,30,pyRound);
  try {
    assert.equal(cv.countNonZero(seed),100);
    assert.equal(result.data[15*30+15],0);
    assert.equal(cv.countNonZero(result),160);
  } finally { result.delete(); seed.delete(); }
});

test('partial area selection matches sorted scores with ties, exclusions and exact budgets', () => {
  for (const Type of [Float32Array,Float64Array]) {
    const scores = Type.from({length:513},(_,i)=>(i*31%23)/23);
    const valid = Uint8Array.from(scores,(_,i)=>Number(i%4!==0));
    const ordered = Array.from(scores.keys()).filter(i=>valid[i]).sort((a,b)=>scores[b]-scores[a]);
    for (const n of [1,5,111,203,381]) {
      const top = new Set(ordered.slice(0,n));
      assert.deepEqual(topAreaMask(scores,n,valid,true),Uint8Array.from(scores,(_,i)=>+top.has(i)));
      const threshold = scores[ordered[n-1]];
      assert.deepEqual(topAreaMask(scores,n,valid),Uint8Array.from(scores,(v,i)=>+(valid[i] && v>=threshold)));
    }
  }
});

test('folded scales and excessive work are rejected before creating maps', () => {
  const scale = points => ({points,cmCoords:[0,1]});
  const top = scale([[0,0],[100,0]]);
  assert.throws(()=>computeRectificationGeometry(top,scale([[100,100],[0,100]])),/reversed/);
  assert.throws(()=>computeRectificationGeometry(top,scale([[0,50],[100,-10]])),/reversed/);
  assert.throws(()=>checkDimensions(8192,8192));
  assert.throws(()=>checkScale(300,.01));
  assert.throws(()=>checkScale(300,50000));
});

test('the nearest anchor wins on shared depth intervals regardless of insertion order', () => {
  const points=[120,170].map((y,i)=>({id:i+1,projected_pt:[150,y],sub_seg:[[150,y-70],[150,y+70]]}));
  for (const records of [points, [...points].reverse()]) {
    assert.equal(nearestDepth(records,[150,170],1),2);
    assert.equal(nearestDepth(records,[150,120],1),1);
  }
});

test('patch labels are reused only for the same mask identity', () => {
  const cache={};
  const hit = (maskId,x,values) => inspectPatch(cv,{kind:'side',click:[x,0],scale:1,maskId,
    mask:{data:Uint8Array.from(values),width:4,height:1}},cache);
  assert.equal(hit(1,0,[255,0,255,255]).area,1);
  const first=cache.current;
  assert.equal(hit(1,2,[255,0,255,255]).area,2);
  assert.equal(cache.current,first);
  assert.equal(hit(2,2,[255,255,255,255]).area,4);
  assert.notEqual(cache.current,first);
});

test('interrupted or empty output pairs are eligible for retry', () => {
  for (const entries of [[{name:'a.csv',size:0}], [{name:'a.csv'},{name:'a.bark.pending'}], []]) {
    const job=inventory([{name:'a.png'},{name:'a.bark'},...entries]);
    assert.equal(job.existing.size,0);
    assert.equal(job.partial.size,1);
    assert.equal(job.remaining.length,1);
  }
});

test('a fatal worker error pauses a batch without consuming the current file', async () => {
  const job = new Batch([{name:'a.png'}],10,{save(){}});
  const actions={load:()=>({}),analyze:()=>{throw Error('worker')},release(){},update(){},interrupted:()=>true};
  await job.run('Dark',actions);
  assert.equal(job.phase,'paused');
  assert.equal(job.done,0);
  await job.run('Dark',{...actions,analyze:()=>({})});
  assert.equal(job.phase,'finished');
  assert.equal(job.progress.saved,1);
});

test('current tracer covers narrow final regions and stays inside the classified surface', () => {
  const width = 300, height = 270, data = new Uint8ClampedArray(width * height * 4);
  for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
    const line = Math.abs(x - (60 + 12*Math.sin(y/36))) < 5 || Math.abs(x - (155 + y*.2)) < 6;
    data.set(line ? [153,63,38,255] : [218,212,208,255], (y*width+x)*4);
  }
  const a = runV53(cv, {width, height, data}, {
    refineLines:true, kernelCm:.05, pxPerCm:30, minAreaCm2:.15, minLineLengthCm:.05,
    analyzeSides:true, fissureTone:'Reddish-brown', snapshot:{ width,height },
  });
  assert.equal(a.status,'ok');
  assert.equal(a.methodRevision, '1.0-r7');
  assert.equal(a.fissureMetrics.length,2);
  assert.equal(Object.keys(a.fissureBottomPts).length,2);
  for (const lines of Object.values(a.fissureBottomPts)) {
    assert.ok(lines.length);
    const ys = lines.flat().map(([,y]) => y);
    assert.ok(Math.max(...ys)-Math.min(...ys) >= height - 5);
    for (const [x,y] of lines.flat()) assert.ok(a.fissureMask.data[Math.round(y)*width+Math.round(x)]);
  }
  assert.ok(a.ridgeTopPtsList.length > 1);
  for (const [x,y] of a.ridgeTopPtsList.flat()) assert.ok(a.ridgeMask.data[Math.round(y)*width+Math.round(x)]);
});

test('warm bands separate from dark sides and only Mixed adds a distinct dark groove', () => {
  const width = 300, height = 270, data = new Uint8ClampedArray(width * height * 4);
  const at = (x,y) => y*width+x;
  for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
    const red = x >= 60 && x < 82;
    const dark = x >= 82 && x < 100 || x >= 200 && x < 208 || y >= 128 && y < 131 && x > 120 && x < 175;
    data.set(red ? [144,61,38,255] : dark ? [30,30,30,255] : [220,217,215,255], at(x,y)*4);
  }
  for (const [fissureTone, extra] of [['Reddish-brown', false], ['Mixed (Dark & Reddish-brown)', true]]) {
    const a = runV53(cv, {width, height, data}, {
      refineLines:true, kernelCm:.05, pxPerCm:30, minAreaCm2:.15, minLineLengthCm:.05,
      analyzeSides:true, fissureTone, snapshot:{width,height},
    });
    assert.equal(a.status,'ok');
    assert.ok(a.fissureMask.data[at(71,129)]);
    assert.ok(a.sideMask.data[at(91,129)]);
    assert.ok(a.ridgeMask.data[at(144,129)]);
    assert.equal(Boolean(a.fissureMask.data[at(204,129)]),extra);
    assert.equal(a.fissureMetrics.length, extra ? 2 : 1);
  }
});

test('a warm colour cast or horizontal bands keep the standard tone calculation', () => {
  const width = 300, height = 270, data = new Uint8ClampedArray(width * height * 4);
  for (const uniform of [true,false]) {
    for (let y=0; y<height; y++) {
      const colour = uniform || y % 60 < 22 ? [144,61,38,255] : [220,217,215,255];
      for (let x=0; x<width; x++) data.set(colour, (y*width+x)*4);
    }
    const candidate = combinedMasks(cv, {width, height, data}, {pxPerCm:30}, true);
    try {
      assert.equal(candidate, null);
    } finally {
      candidate?.fusedMat.delete();
    }
  }
});

test('Mixed keeps dark and red grooves off the warm crown of a shaded ridge at both scales', () => {
  for (const pxPerCm of [30, 60]) {
    const width = 10 * pxPerCm, height = 6 * pxPerCm;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const u = x / pxPerCm, v = y / pxPerCm;
      const rgb = Math.abs(u - 2) < .15 ? [30, 28, 27] :
        Math.abs(u - 7) < .09 ? [163, 106, 79] :
        v < 1 ? [103, 82, 71] :
        u > 3 && u < 5 && v > 2 && v < 4 ? [147, 122, 102] : [132, 130, 126];
      data.set([...rgb, 255], 4 * (y * width + x));
    }
    const a = runV53(cv, {width, height, data}, {
      refineLines: true, kernelCm: .05, pxPerCm, minAreaCm2: .15, minLineLengthCm: .05,
      analyzeSides: false, fissureTone: 'Mixed (Dark & Reddish-brown)', snapshot: {width, height},
    });
    assert.equal(a.status, 'ok');
    const fissure = (x, y) => Boolean(a.fissureMask.data[(y * width + x) * pxPerCm]);
    for (const y of [.5, 3, 5]) {
      assert.ok(fissure(2, y) && fissure(7, y), 'retain both grooves');
      assert.ok(!fissure(4, y), 'exclude broad warm patches');
    }
  }
});

test('warm bands on dim bark retain ridge surfaces and Mixed recovers a transverse crack', () => {
  for (const pxPerCm of [40,80]) {
    const width = 10*pxPerCm, height = 6*pxPerCm;
    const data = new Uint8ClampedArray(width*height*4);
    const at = (x,y) => y*pxPerCm*width+x*pxPerCm;
    for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
      const u=x/pxPerCm, v=y/pxPerCm;
      const warm = Math.abs(u-2)<.18 || Math.abs(u-8)<.18;
      const crack = Math.abs(v-3)<.07 && u>4 && u<6;
      const shadow = u>2.2 && u<2.6;
      const level = crack ? 14 : shadow ? 44 : 85;
      data.set(warm ? [112,62,47,255] : [level+4,level,level-4,255], (y*width+x)*4);
    }
    for (const mixed of [true,false]) {
      const masks = combinedMasks(cv, {width,height,data}, {pxPerCm,analyzeSides:true}, mixed);
      assert.ok(masks);
      try {
        assert.equal(masks.sides[at(5,1)],0);
        assert.equal(masks.sides[at(2.4,1)],255);
        assert.equal(masks.fusedMat.data[at(2,1)],255);
        assert.equal(Boolean(masks.fusedMat.data[at(5,3)]),mixed);
        assert.equal(masks.fusedMat.data[at(5,1)],0);
      } finally {
        masks.fusedMat.delete();
      }
    }
  }
});

test('a dark flank wider than the local window stays separate from a shiny ridge', () => {
  for (const pxPerCm of [40,80]) {
    const width = 10*pxPerCm, height = 4*pxPerCm;
    const data = new Uint8ClampedArray(width*height*4);
    for (let i=0; i<width*height; i++) {
      const u = (i%width)/pxPerCm;
      const groove = Math.abs(u-2)<.18 || Math.abs(u-8)<.18;
      const g = u>4 && u<6 ? 150 : 75;
      data.set(groove ? [116,61,45,255] : [g+4,g,g-4,255], 4*i);
    }
    const at = x => width*(height/2) + x*pxPerCm;
    for (const mixed of [true,false]) {
      const on = combinedMasks(cv, {width,height,data}, {pxPerCm,analyzeSides:true}, mixed);
      const off = combinedMasks(cv, {width,height,data}, {pxPerCm,analyzeSides:false}, mixed);
      try {
        assert.equal(on.sides[at(3)],255);
        assert.equal(on.sides[at(5)],0);
        assert.equal(on.fusedMat.data[at(2)],255);
        assert.equal(on.fusedMat.data[at(3)],0);
        assert.deepEqual(on.fusedMat.data,off.fusedMat.data);
        assert.ok(!off.sides.some(Boolean));
      } finally {
        on.fusedMat.delete();
        off.fusedMat.delete();
      }
    }
  }
});

test('Light recovers axial bands only after an empty or saturated colour result', () => {
  const size = 400;
  const bgr = new cv.Mat(size,size,cv.CV_8UC3);
  const mask = new cv.Mat(size,size,cv.CV_8UC1);
  try {
    for (const vertical of [true,false]) {
      const source = bgr.data;
      for (let i=0; i<size*size; i++) {
        const axis = vertical ? i%size : Math.floor(i/size);
        source.fill(axis%80<10 ? 160 : 90,3*i,3*i+3);
      }
      for (const initial of [0,255]) {
        mask.data.fill(initial);
        recoverLightBands(cv,bgr,mask,40);
        assert.equal(mask.data[100*size+83],vertical ? 255 : initial);
        assert.equal(mask.data[100*size+120],vertical ? 0 : initial);
      }
      mask.data.fill(0);
      mask.data.fill(255,0,40*size);
      const before = mask.data.slice();
      recoverLightBands(cv,bgr,mask,40);
      assert.deepEqual(mask.data,before);
    }
  } finally {
    mask.delete();
    bgr.delete();
  }
});
