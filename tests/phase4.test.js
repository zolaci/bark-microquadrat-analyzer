import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

import { graduationProjection } from '../src/algorithms/geometry.js';
import { waitForOpenCV } from '../src/algorithms/opencvLoader.js';
import {
  samplePolylinePoints,
  convolveSame3,
  findGraduationPeaks,
  detectGraduationsAlongPolyline,
  sortPointsAlongPolyline,
  getNearestPointIndex,
  computeCalibratedCmCoords,
  interp1D,
  computeRectificationGeometry,
  computeSingleScaleGeometry,
  rectifyImage,
} from '../src/algorithms/rectification.js';
import {
  computeInteractiveCropRect,
  computeMarginCropRows,
  cropRgbaBuffer,
  computeBoxZoomView,
} from '../src/image/cropUtils.js';
import { getState, setState, resetState, resetAnalysisState } from '../src/state/AppState.js';
import { runFissurePipeline } from '../src/algorithms/fissurePipeline.js';
import { FISSURE_TONES } from '../src/algorithms/segmentation.js';

const require = createRequire(import.meta.url);
const rawCv = require('@techstark/opencv-js');

let cv = null;

/**
 * Create a synthetic skewed bark + two-scale RGBA buffer.
 * Top scale runs from (40, 50) to (340, 70) with 6 dark graduations (0..5 cm).
 * Bottom scale runs from (20, 250) to (360, 220) with 6 dark graduations (0..5 cm).
 * Central region has vertical dark fissures on lighter bark.
 */
function createSkewedScaleImage(width = 400, height = 300) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  // Light bark background
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const tex = ((x * 7 + y * 13) % 15);
      rgba[idx] = 175 + tex;
      rgba[idx + 1] = 160 + tex;
      rgba[idx + 2] = 140 + tex;
      rgba[idx + 3] = 255;
    }
  }

  // Draw white scale strips + dark graduation marks perpendicular-ish (vertical graduations)
  const drawScale = (p0, p1, numMarks) => {
    for (let s = 0; s <= 400; s++) {
      const t = s / 400;
      const rx = Math.round(p0[0] + t * (p1[0] - p0[0]));
      const ry = Math.round(p0[1] + t * (p1[1] - p0[1]));
      for (let dy = -6; dy <= 6; dy++) {
        const yy = ry + dy;
        if (yy < 0 || yy >= height || rx < 0 || rx >= width) continue;
        const idx = (yy * width + rx) * 4;
        rgba[idx] = 245;
        rgba[idx + 1] = 245;
        rgba[idx + 2] = 245;
      }
    }
    for (let k = 0; k < numMarks; k++) {
      const t = k / (numMarks - 1);
      const tx = Math.round(p0[0] + t * (p1[0] - p0[0]));
      const ty = Math.round(p0[1] + t * (p1[1] - p0[1]));
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -6; dy <= 6; dy++) {
          const xx = tx + dx;
          const yy = ty + dy;
          if (xx < 0 || xx >= width || yy < 0 || yy >= height) continue;
          const idx = (yy * width + xx) * 4;
          rgba[idx] = 15;
          rgba[idx + 1] = 15;
          rgba[idx + 2] = 15;
        }
      }
    }
  };

  drawScale([40, 50], [340, 70], 6);
  drawScale([20, 250], [360, 220], 6);

  // Dark vertical fissures in middle bark zone (y=90..200)
  for (const fx of [120, 190, 260]) {
    for (let y = 95; y <= 195; y++) {
      for (let dx = -6; dx <= 6; dx++) {
        const x = fx + dx;
        const idx = (y * width + x) * 4;
        rgba[idx] = 25;
        rgba[idx + 1] = 22;
        rgba[idx + 2] = 20;
      }
    }
  }

  return { rgba, width, height };
}

describe('Phase 4: Perspective Rectification, Cropping & Box Zoom', () => {
  before(async () => {
    const res = await waitForOpenCV(rawCv);
    cv = res.cv;
    assert.ok(cv && typeof cv.Mat === 'function');
  });

  it('samplePolylinePoints matches Python linspace sampling without duplicate interior joints', () => {
    const poly = [[0, 0], [10, 0], [10, 10]];
    const { xs, ys, count } = samplePolylinePoints(poly);
    // Segment 1: ceil(10)=10 samples endpoint=False -> x=0..9; Segment 2: ceil(10)=10 endpoint=True -> y=0..10 (10 samples)
    assert.equal(count, 20);
    assert.equal(xs[0], 0);
    assert.equal(xs[9], 9);
    assert.equal(xs[10], 10);
    assert.equal(ys[10], 0);
    assert.equal(ys[19], 10);
  });

  it('convolveSame3 and findGraduationPeaks preserve Python boundary and min_dist_px behavior', () => {
    const inv = new Float32Array([0, 0, 200, 0, 0, 220, 0, 0]);
    const sm = convolveSame3(inv, [0.25, 0.5, 0.25]);
    assert.deepEqual(Array.from(sm), [0, 50, 100, 50, 55, 110, 55, 0]);
    const peaks = findGraduationPeaks(sm, 70);
    assert.deepEqual(peaks, [2, 5]);
  });

  it('detectGraduationsAlongPolyline detects all 6 graduations along skewed synthetic scale', () => {
    const { rgba, width, height } = createSkewedScaleImage();
    const graduations = detectGraduationsAlongPolyline(cv, rgba, width, height, [[40, 50], [340, 70]], 70);
    assert.equal(graduations.length, 6, `Expected 6 graduations, got ${graduations.length}`);
    // Verify monotonic ordering along X and proximity to expected endpoints
    assert.ok(Math.abs(graduations[0][0] - 40) <= 3);
    assert.ok(Math.abs(graduations[5][0] - 340) <= 3);
    for (let i = 1; i < graduations.length; i++) {
      assert.ok(graduations[i][0] > graduations[i - 1][0]);
    }
  });

  it('sortPointsAlongPolyline orders manually added points along multi-segment polyline', () => {
    const poly = [[10, 10], [110, 10], [110, 110]];
    const pts = [[110, 60], [50, 12], [20, 9], [108, 100]];
    const sorted = sortPointsAlongPolyline(pts, poly);
    assert.deepEqual(sorted, [[20, 9], [50, 12], [110, 60], [108, 100]]);
  });

  it('getNearestPointIndex & computeCalibratedCmCoords match Python calibration', () => {
    const pts = [[10, 20], [50, 20], [90, 20], [130, 20]];
    assert.equal(getNearestPointIndex(pts, [55, 22], 1.0), 1);
    assert.equal(getNearestPointIndex(pts, [55, 22], 10.0), null); // 5.38 * 10 > 30
    const cmCoords = computeCalibratedCmCoords(4, 1, 3, 2.0); // 2 intervals = 2.0 cm => 1.0 cm/tick
    assert.deepEqual(cmCoords, [0, 1, 2, 3]);
  });

  it('straightens one edge using measured spacing and samples only the selected side', () => {
    const points = [[10,20],[40,20],[90,20]];
    const line = { points, cmCoords:[0,1,2] };
    const rgba = new Uint8ClampedArray(100*60*4);
    for (let i=0; i<6000; i++) rgba.set([i%100, Math.floor(i/100), 0, 255],4*i);
    const out = rectifyImage(cv,rgba,100,60,line,undefined,'below');
    assert.deepEqual([out.width,out.height,out.pxPerCm], [80,39,40]);
    assert.ok(Math.abs(out.rgbaData[40*4]-40) <= 1); // centre is the measured 1 cm mark
    assert.equal(out.rgbaData[1],21);
    assert.equal(out.rgbaData.at(-3),59);
    const back = { ...line, points:points.slice().reverse() };
    assert.deepEqual(rectifyImage(cv,rgba,100,60,back,undefined,'below'),out);
    const top = rectifyImage(cv,rgba,100,60,back,undefined,'above');
    assert.deepEqual([top.height,top.rgbaData[1],top.rgbaData.at(-3)], [20,0,19]);
  });

  it('requires a horizontal scale and keeps tilted and curved paths inside the image', () => {
    const vertical = {points:[[40,380],[40,20]],cmCoords:[0,9]};
    assert.throws(() => computeSingleScaleGeometry(vertical,100,400,'below'), /horizontal/);
    const long = computeSingleScaleGeometry({points:[[20,10],[80,10]],cmCoords:[0,2]},100,400,'below');
    const stripX = new Float32Array(long.outW), stripY = new Float32Array(long.outW);
    long.fill(stripX,stripY,256,1);
    assert.deepEqual([stripX[0],stripX.at(-1),stripY[0]],[20.5,79.5,267]);
    const tilted = {points:[[30,20],[50,22],[80,40]],cmCoords:[0,1,2]};
    for (const side of ['above','below']) {
      const g = computeSingleScaleGeometry(tilted,100,100,side);
      const x = new Float32Array(g.outW*g.outH), y = new Float32Array(x.length);
      g.fill(x,y,0,g.outH);
      for (const map of [x,y]) assert.ok(map.every(v => v>=0 && v<=99));
    }
  });

  it('rejects invalid single scale maps before remapping', () => {
    const run = (points,cmCoords=[0,1,2],side='below') =>
      computeSingleScaleGeometry({points,cmCoords},100,60,side);
    const valid = [[0,0],[40,0],[80,0]];
    assert.throws(() => run(valid, [0,1,1]));
    assert.throws(() => run(valid, undefined, 'above'));
    assert.throws(() => run(valid, undefined, 'left'));
    assert.throws(() => run([[0,2],[60,2],[30,2]]));
    assert.throws(() => run([[0,2],[0,2],[30,2]]));
    assert.throws(() => run([[0,2],[40,2],[102,2]]));
  });

  it('snaps a graduation only within 35 screen pixels of the current trace', () => {
    const line = { polyline: [[0, 5], [500, 5]] };
    assert.deepEqual(graduationProjection(line, [110, 22], 2).projPt, [110, 5]);
    assert.equal(graduationProjection(line, [110, 22.5], 2), null);
    assert.equal(graduationProjection(line, [110, 22], 3), null);
    assert.equal(graduationProjection(null, [10, 5], 1), null);
  });

  it('uses the shared centimetre range at both ends when scales have different spans', () => {
    const top = { points: [[0,0],[1000,0]], cmCoords: [0,10] };
    const bottom = { points: [[0,300],[600,300]], cmCoords: [0,6] };
    const strip = computeRectificationGeometry(top, bottom, false);
    assert.deepEqual([strip.outW,strip.outH,strip.targetPxCm], [600,300,100]);
    const shifted = { points: [[200,300],[1200,300]], cmCoords: [2,12] };
    const {mapX, mapY, outW, outH} = computeRectificationGeometry(top, shifted);
    assert.deepEqual([outW,outH], [800,300]);
    assert.deepEqual([mapX[0],mapY[0],mapX.at(-1),mapY.at(-1)], [200,0,1000,300]);
  });

  it('computeRectificationGeometry and rectifyImage produce expected dimensions, scale, and pixel output', () => {
    const { rgba, width, height } = createSkewedScaleImage();
    const marksTop = detectGraduationsAlongPolyline(cv, rgba, width, height, [[40, 50], [340, 70]], 70);
    const marksBot = detectGraduationsAlongPolyline(cv, rgba, width, height, [[20, 250], [360, 220]], 70);

    const cmTop = computeCalibratedCmCoords(marksTop.length, 0, marksTop.length - 1, 5.0);
    const cmBot = computeCalibratedCmCoords(marksBot.length, 0, marksBot.length - 1, 5.0);

    const lineA = { polyline: [[40, 50], [340, 70]], points: marksTop, cmCoords: cmTop };
    const lineB = { polyline: [[20, 250], [360, 220]], points: marksBot, cmCoords: cmBot };

    const rectRes = rectifyImage(cv, rgba, width, height, lineA, lineB);
    assert.ok(rectRes.width > 280 && rectRes.width < 360, `Unexpected outW=${rectRes.width}`);
    assert.ok(rectRes.height > 150 && rectRes.height < 210, `Unexpected outH=${rectRes.height}`);
    assert.ok(rectRes.pxPerCm > 55 && rectRes.pxPerCm < 75, `Unexpected pxPerCm=${rectRes.pxPerCm}`);
    assert.equal(rectRes.rgbaData.length, rectRes.width * rectRes.height * 4);

    // Every pixel must have opaque alpha = 255
    for (let i = 3; i < rectRes.rgbaData.length; i += 4) {
      assert.equal(rectRes.rgbaData[i], 255);
    }

    // Verify Phase 2 + Phase 3 pipeline runs cleanly on the rectified image
    const pipelineOut = runFissurePipeline(
      cv,
      { data: rectRes.rgbaData, width: rectRes.width, height: rectRes.height },
      {
        pxPerCm: rectRes.pxPerCm,
        fissureTone: FISSURE_TONES.DARK,
        kernelCm: 0.05,
        minAreaCm2: 0.1,
        minLineLengthCm: 0.05,
        analyzeSides: true,
      },
    );
    assert.equal(pipelineOut.width, rectRes.width);
    assert.equal(pipelineOut.height, rectRes.height);
    assert.ok(pipelineOut.fissureMetrics.length >= 1);
  });

  it('computeInteractiveCropRect enforces >=10x10 minimum and cropRgbaBuffer slices exact pixels', () => {
    const tooSmall = computeInteractiveCropRect([10, 10], [19, 25], 100, 100);
    assert.equal(tooSmall.valid, false);

    const ok = computeInteractiveCropRect([50.9, 60.7], [10.2, 20.8], 100, 100);
    assert.equal(ok.valid, true);
    assert.equal(ok.xMin, 10);
    assert.equal(ok.yMin, 20);
    assert.equal(ok.xMax, 50);
    assert.equal(ok.yMax, 60);
    assert.equal(ok.width, 40);
    assert.equal(ok.height, 40);

    const src = new Uint8ClampedArray(100 * 100 * 4);
    for (let y = 0; y < 100; y++) {
      for (let x = 0; x < 100; x++) {
        const idx = (y * 100 + x) * 4;
        src[idx] = x;
        src[idx + 1] = y;
        src[idx + 2] = 42;
        src[idx + 3] = 255;
      }
    }
    const cropped = cropRgbaBuffer(src, 100, 100, ok.xMin, ok.yMin, ok.xMax, ok.yMax);
    assert.equal(cropped.width, 40);
    assert.equal(cropped.height, 40);
    // Top-left pixel of crop should be (10, 20, 42, 255)
    assert.deepEqual(Array.from(cropped.data.slice(0, 4)), [10, 20, 42, 255]);
  });

  it('computeMarginCropRows validates scale, rounding, and height bounds', () => {
    assert.equal(computeMarginCropRows(5, 5, null, 200).reason, 'no-scale');
    assert.equal(computeMarginCropRows(-1, 5, 50, 200).reason, 'invalid-number');
    assert.equal(computeMarginCropRows(20, 20, 50, 200).reason, 'exceeds-height'); // 100 + 100 >= 190

    const valid = computeMarginCropRows(5.0, 10.0, 50.0, 200);
    assert.equal(valid.valid, true);
    assert.equal(valid.topPx, 25);
    assert.equal(valid.botPx, 50);
    assert.equal(valid.newHeight, 125);
  });

  it('computeBoxZoomView matches Python 95% viewport fit and >15px threshold', () => {
    const view0 = { scale: 1.0, panX: 0, panY: 0 };
    const ignored = computeBoxZoomView(100, 100, 115, 130, 800, 600, view0, 1000, 1000);
    assert.equal(ignored.applied, false);

    const zoomed = computeBoxZoomView(100, 100, 300, 200, 800, 600, view0, 1000, 1000);
    assert.equal(zoomed.applied, true);
    // wSel=200, hSel=100, cw=800, ch=600 -> min(800/200, 600/100)*0.95 = 4 * 0.95 = 3.8
    assert.ok(Math.abs(zoomed.scale - 3.8) < 1e-9);
    // ixMid=200, iyMid=150 -> panX = 400 - 200*3.8 = -360, panY = 300 - 150*3.8 = -270
    assert.ok(Math.abs(zoomed.panX - (-360)) < 1e-9);
    assert.ok(Math.abs(zoomed.panY - (-270)) < 1e-9);
  });

  it('interp1D matches numpy.interp clamping and linear segments', () => {
    const out = interp1D([-1, 0, 0.5, 2.0, 5.0], [0, 1, 3], [10, 20, 60]);
    assert.deepEqual(Array.from(out), [10, 10, 15, 40, 60]);
  });

  it('full Phase 4 sequence (rectify -> analyze -> interactive crop -> analyze -> margin crop -> analyze) & AppState invariants', () => {
    const { rgba, width, height } = createSkewedScaleImage();
    const marksTop = detectGraduationsAlongPolyline(cv, rgba, width, height, [[40, 50], [340, 70]], 70);
    const marksBot = detectGraduationsAlongPolyline(cv, rgba, width, height, [[20, 250], [360, 220]], 70);
    const cmTop = computeCalibratedCmCoords(marksTop.length, 0, marksTop.length - 1, 5.0);
    const cmBot = computeCalibratedCmCoords(marksBot.length, 0, marksBot.length - 1, 5.0);

    // Step 1: Rectify
    const rectRes = rectifyImage(
      cv,
      rgba,
      width,
      height,
      { polyline: [[40, 50], [340, 70]], points: marksTop, cmCoords: cmTop },
      { polyline: [[20, 250], [360, 220]], points: marksBot, cmCoords: cmBot },
    );

    const pRect = runFissurePipeline(
      cv,
      { data: rectRes.rgbaData, width: rectRes.width, height: rectRes.height },
      { pxPerCm: rectRes.pxPerCm, fissureTone: FISSURE_TONES.DARK, analyzeSides: true },
    );
    assert.equal(pRect.width, rectRes.width);
    assert.ok(pRect.fissureMetrics.length >= 1);

    // Step 2: Interactive crop
    const ic = computeInteractiveCropRect([10, 15], [rectRes.width - 10, rectRes.height - 15], rectRes.width, rectRes.height);
    assert.equal(ic.valid, true);
    const cropped1 = cropRgbaBuffer(rectRes.rgbaData, rectRes.width, rectRes.height, ic.xMin, ic.yMin, ic.xMax, ic.yMax);

    const pCrop1 = runFissurePipeline(
      cv,
      { data: cropped1.data, width: cropped1.width, height: cropped1.height },
      { pxPerCm: rectRes.pxPerCm, fissureTone: FISSURE_TONES.DARK, analyzeSides: true },
    );
    assert.equal(pCrop1.width, cropped1.width);
    assert.equal(pCrop1.height, cropped1.height);

    // Step 3: Margin crop (2 mm top, 2 mm bottom)
    const mc = computeMarginCropRows(2.0, 2.0, rectRes.pxPerCm, cropped1.height);
    assert.equal(mc.valid, true);
    const cropped2 = cropRgbaBuffer(cropped1.data, cropped1.width, cropped1.height, 0, mc.topPx, cropped1.width, cropped1.height - mc.botPx);

    const pCrop2 = runFissurePipeline(
      cv,
      { data: cropped2.data, width: cropped2.width, height: cropped2.height },
      { pxPerCm: rectRes.pxPerCm, fissureTone: FISSURE_TONES.DARK, analyzeSides: true },
    );
    assert.equal(pCrop2.width, cropped2.width);
    assert.equal(pCrop2.height, cropped2.height);

    // Step 4: Verify AppState resetAnalysisState clears stale masks/depths while preserving metadata, pxPerCm, tone, params
    resetState();
    setState({
      pxPerCm: rectRes.pxPerCm,
      fissureTone: FISSURE_TONES.DARK,
      metadata: { id: 'BARK-042', species: 'Quercus robur' },
      params: { analyzeSides: true, kernelCm: 0.08 },
      analysis: {
        fissureMask: { data: pCrop2.fissureMask, width: pCrop2.width, height: pCrop2.height },
        fissureDepths: { 1: 0.4 },
        fissureDepthRecords: [{ id: 1, depth_mm: 4.0 }],
        vIndex: pCrop2.vIndex,
      },
    });
    resetAnalysisState();
    const st = getState();
    assert.equal(st.analysis.fissureMask, null);
    assert.deepEqual(st.analysis.fissureDepthRecords, []);
    assert.deepEqual(st.analysis.fissureDepths, {});
    assert.equal(st.pxPerCm, rectRes.pxPerCm);
    assert.equal(st.fissureTone, FISSURE_TONES.DARK);
    assert.equal(st.metadata.id, 'BARK-042');
    assert.equal(st.params.analyzeSides, true);
  });
});
