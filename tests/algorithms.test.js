import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

import { waitForOpenCV } from '../src/algorithms/opencvLoader.js';
import {
  bfsToTarget,
  computePca2D,
  isLineInMask,
  smoothAndDeislandMask,
  uint8ArrayToMat,
} from '../src/algorithms/cvUtils.js';
import { thinningZhangSuen } from '../src/algorithms/thinning.js';
import { extractPatchSpine } from '../src/algorithms/spineExtraction.js';
import { FISSURE_TONES, runToneSegmentation } from '../src/algorithms/segmentation.js';
import { runFissurePipeline } from '../src/algorithms/fissurePipeline.js';
import { classifyRidgeAndSide, extractRidgeSpinesAndXIndex } from '../src/algorithms/ridgeSideClassify.js';
import { projectPointOnPolyline, extractSubsegment } from '../src/algorithms/geometry.js';
import { recalculate3dSideGeometry, computeEcologicalIndices } from '../src/algorithms/ecologicalIndices.js';

const require = createRequire(import.meta.url);
const rawCv = require('@techstark/opencv-js');

let cv = null;

function makeMask(w, h, drawFn) {
  const data = new Uint8Array(w * h);
  drawFn((x, y) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix >= 0 && ix < w && iy >= 0 && iy < h) {
      data[iy * w + ix] = 255;
    }
  });
  return data;
}

function drawThickSegment(setPx, x0, y0, x1, y1, radius) {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(dist * 2));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const cx = x0 + (x1 - x0) * t;
    const cy = y0 + (y1 - y0) * t;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy <= radius * radius) {
          setPx(cx + dx, cy + dy);
        }
      }
    }
  }
}

describe('Phase 2 Scientific Algorithms (Technical & Geometric Unit Tests)', () => {
  before(async () => {
    const res = await waitForOpenCV(rawCv);
    cv = res.cv;
    assert.ok(cv && typeof cv.Mat === 'function', 'OpenCV.js Mat should be available');
  });

  it('computePca2D matches expected orientation and aspect ratio', () => {
    const xs = [0, 10, 20, 10];
    const ys = [0, 2, 4, 5];
    const pca = computePca2D(xs, ys, 4);
    assert.ok(Math.abs(pca.meanX - 10) < 1e-6);
    assert.ok(Math.abs(pca.meanY - 2.75) < 1e-6);
    // Matches Python cv2.PCACompute2 output: val1=52.06699, val2=1.6205084
    assert.ok(Math.abs(pca.val1 - 52.06699) < 1e-3, `val1=${pca.val1}`);
    assert.ok(Math.abs(pca.val2 - 1.6205084) < 1e-3, `val2=${pca.val2}`);
    assert.ok(pca.angleDeg >= 0 && pca.angleDeg < 180);
    assert.ok(pca.aspectRatio > 5.0);
  });

  it('isLineInMask validates interior vs gap-crossing lines', () => {
    const w = 30;
    const h = 30;
    const mask = makeMask(w, h, (setPx) => {
      for (let y = 5; y <= 15; y++) {
        for (let x = 4; x <= 10; x++) setPx(x, y);
        for (let x = 18; x <= 25; x++) setPx(x, y);
      }
    });
    assert.equal(isLineInMask([5, 10], [9, 10], mask, w, h), true);
    assert.equal(isLineInMask([5, 10], [22, 10], mask, w, h), false);
    assert.equal(isLineInMask([-1, 10], [5, 10], mask, w, h), false);
  });

  it('bfsToTarget finds mask-constrained shortest path around a hole', () => {
    const w = 25;
    const h = 25;
    const comp = makeMask(w, h, (setPx) => {
      for (let y = 2; y <= 22; y++) {
        for (let x = 2; x <= 22; x++) {
          // Leave central obstacle at x=10..14, y=6..18
          if (x >= 10 && x <= 14 && y >= 6 && y <= 18) continue;
          setPx(x, y);
        }
      }
    });
    const target = makeMask(w, h, (setPx) => {
      for (let y = 8; y <= 16; y++) setPx(18, y);
    });

    const { path, length } = bfsToTarget([6, 12], target, comp, w, h);
    assert.ok(path && path.length > 5, 'Should find a path around obstacle');
    assert.ok(Number.isFinite(length) && length > 12);
    for (const [px, py] of path) {
      assert.ok(comp[py * w + px] > 0, `Path pixel (${px},${py}) must stay inside mask`);
    }
  });

  it('thinningZhangSuen produces 1px skeleton preserving Y-junction', () => {
    const w = 50;
    const h = 50;
    const thickY = makeMask(w, h, (setPx) => {
      drawThickSegment(setPx, 25, 42, 25, 22, 2);
      drawThickSegment(setPx, 25, 22, 12, 8, 2);
      drawThickSegment(setPx, 25, 22, 38, 8, 2);
    });

    const thin = thinningZhangSuen(thickY, w, h);
    let fgCount = 0;
    let junctionCount = 0;

    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        if (thin[y * w + x] > 0) {
          fgCount++;
          let nbs = 0;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              if (thin[(y + dy) * w + (x + dx)] > 0) nbs++;
            }
          }
          if (nbs >= 3) junctionCount++;
        }
      }
    }

    assert.ok(fgCount > 20 && fgCount < 120, `Thinned foreground count=${fgCount}`);
    assert.ok(junctionCount >= 1, 'Should preserve at least one branch junction pixel');
  });

  it('extractPatchSpine preserves Y-branch geometry strictly inside mask', () => {
    const w = 80;
    const h = 100;
    const yMask = makeMask(w, h, (setPx) => {
      drawThickSegment(setPx, 40, 88, 40, 48, 5);
      drawThickSegment(setPx, 40, 48, 20, 14, 5);
      drawThickSegment(setPx, 40, 48, 60, 14, 5);
    });

    const res = extractPatchSpine(cv, yMask, w, h, 10);
    assert.ok(res.segments.length >= 2, `Expected >=2 branch segments for Y-shape, got ${res.segments.length}`);

    for (const seg of res.segments) {
      assert.ok(seg.length >= 2);
      for (let i = 0; i < seg.length - 1; i++) {
        assert.equal(
          isLineInMask(seg[i], seg[i + 1], yMask, w, h),
          true,
          'Every extracted spine segment must lie strictly inside component mask',
        );
      }
    }
  });

  it('extractPatchSpine preserves X-crossing geometry without collapsing branches', () => {
    const w = 90;
    const h = 90;
    const xMask = makeMask(w, h, (setPx) => {
      drawThickSegment(setPx, 15, 15, 75, 75, 4);
      drawThickSegment(setPx, 75, 15, 15, 75, 4);
    });

    const res = extractPatchSpine(cv, xMask, w, h, 10);
    assert.ok(res.segments.length >= 3, `Expected >=3 segments at X junction, got ${res.segments.length}`);
  });

  it('smoothAndDeislandMask removes tiny islands and preserves large patches', () => {
    const w = 60;
    const h = 60;
    const mask = makeMask(w, h, (setPx) => {
      // Large patch (~20x20 = 400 px)
      for (let y = 10; y < 30; y++) {
        for (let x = 10; x < 30; x++) setPx(x, y);
      }
      // Small island (2x2 = 4 px)
      setPx(50, 50); setPx(51, 50); setPx(50, 51); setPx(51, 51);
    });

    const mat = uint8ArrayToMat(cv, mask, w, h);
    const out = smoothAndDeislandMask(cv, mat, 25, 3);
    try {
      assert.equal(out.data[50 * w + 50], 0, 'Small island should be removed');
      assert.equal(out.data[20 * w + 20], 255, 'Large patch interior should remain');
    } finally {
      mat.delete();
      out.delete();
    }
  });

  it('runFissurePipeline segments synthetic dark fissures and produces valid metrics & V-index', () => {
    const w = 160;
    const h = 160;
    const rgba = new Uint8ClampedArray(w * h * 4);

    // Fill light neutral bark ridge background (R=200, G=195, B=185)
    for (let p = 0; p < w * h; p++) {
      rgba[p * 4] = 200;
      rgba[p * 4 + 1] = 195;
      rgba[p * 4 + 2] = 185;
      rgba[p * 4 + 3] = 255;
    }

    // Paint two dark vertical Y-shaped / straight fissures (R=25, G=22, B=20)
    const fissureMaskRef = makeMask(w, h, (setPx) => {
      drawThickSegment(setPx, 45, 20, 45, 130, 5);
      drawThickSegment(setPx, 45, 65, 25, 30, 4);
      drawThickSegment(setPx, 115, 25, 115, 135, 5);
    });
    for (let p = 0; p < w * h; p++) {
      if (fissureMaskRef[p] > 0) {
        rgba[p * 4] = 25;
        rgba[p * 4 + 1] = 22;
        rgba[p * 4 + 2] = 20;
      }
    }

    const result = runFissurePipeline(
      cv,
      { data: rgba, width: w, height: h },
      {
        pxPerCm: 40,
        fissureTone: FISSURE_TONES.DARK,
        kernelCm: 0.05,
        minAreaCm2: 0.15,
        minSpineLengthCm: 0.2,
      },
    );

    assert.equal(result.width, w);
    assert.equal(result.height, h);
    assert.equal(result.fissureMetrics.length, 2, 'Should detect 2 dark fissure patches');
    assert.ok(result.vIndex >= 1, `Y-branch should produce V-index >= 1, got ${result.vIndex}`);
    assert.ok(result.intermediateMasks.dark instanceof Uint8Array);
    if (result.analysisVersion === 'v50-web') {
      assert.equal(result.intermediateMasks.reddishBrown, null);
      assert.equal(result.intermediateMasks.light, null);
    } else {
      assert.ok(result.intermediateMasks.reddishBrown instanceof Uint8Array);
      assert.ok(result.intermediateMasks.light instanceof Uint8Array);
      assert.ok(result.intermediateMasks.fused instanceof Uint8Array);
    }
    assert.ok(result.summary.totalFissureAreaCm2 > 0);
    assert.ok(result.summary.meanFissureLengthCm > 0);
    assert.ok(result.summary.meanFissureWidthCm > 0);
  });

  it('runFissurePipeline supports Reddish-brown, Mixed, and Light tones and rejects invalid inputs', () => {
    const w = 120;
    const h = 140;
    const rgba = new Uint8ClampedArray(w * h * 4);

    // Neutral grey background (R=150, G=150, B=150)
    for (let p = 0; p < w * h; p++) {
      rgba[p * 4] = 150;
      rgba[p * 4 + 1] = 150;
      rgba[p * 4 + 2] = 150;
      rgba[p * 4 + 3] = 255;
    }

    // Paint a vertical reddish-brown strip (R=140, G=75, B=45 -> R>G*1.1, G>B, R>50, high a*)
    for (let y = 15; y <= 125; y++) {
      for (let x = 25; x <= 35; x++) {
        const p = y * w + x;
        rgba[p * 4] = 140;
        rgba[p * 4 + 1] = 75;
        rgba[p * 4 + 2] = 45;
      }
    }

    // Paint a vertical light sandy strip (R=220, G=195, B=130 -> high L*, B*>130, 128<=a*<=148, R>=G>B)
    for (let y = 15; y <= 125; y++) {
      for (let x = 75; x <= 85; x++) {
        const p = y * w + x;
        rgba[p * 4] = 220;
        rgba[p * 4 + 1] = 195;
        rgba[p * 4 + 2] = 130;
      }
    }

    const rbRes = runFissurePipeline(
      cv,
      { data: rgba, width: w, height: h },
      { pxPerCm: 40, fissureTone: FISSURE_TONES.REDDISH_BROWN, minAreaCm2: 0.15, minSpineLengthCm: 0.2 },
    );
    assert.equal(rbRes.fissureMetrics.length, 1, 'Reddish-brown mode should detect the reddish strip');
    assert.equal(rbRes.reddishBrownDetected, true);

    const lightRes = runFissurePipeline(
      cv,
      { data: rgba, width: w, height: h },
      { pxPerCm: 40, fissureTone: FISSURE_TONES.LIGHT, minAreaCm2: 0.15, minSpineLengthCm: 0.2 },
    );
    assert.equal(lightRes.fissureMetrics.length, 1, 'Light mode should detect the sandy light strip');

    const mixedRes = runFissurePipeline(
      cv,
      { data: rgba, width: w, height: h },
      { pxPerCm: 40, fissureTone: FISSURE_TONES.MIXED, minAreaCm2: 0.15, minSpineLengthCm: 0.2 },
    );
    assert.ok(mixedRes.fissureMetrics.length >= 1);

    assert.throws(
      () => runFissurePipeline(cv, { data: rgba, width: w, height: h }, { pxPerCm: 0, fissureTone: FISSURE_TONES.DARK }),
      /px\/cm/i,
    );
    assert.throws(
      () => runFissurePipeline(cv, { data: rgba, width: w, height: h }, { pxPerCm: 40, fissureTone: '' }),
      /fissure tone/i,
    );
  });
});

describe('Phase 3 Step 1: Ridge/Side Classification, Ridge Spines & X-Index', () => {
  it('analyzeSides=false sets ridgeMask = complement(fissureMask) and sideMask = 0', () => {
    const w = 120;
    const h = 120;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let p = 0; p < w * h; p++) {
      rgba[p * 4] = 190;
      rgba[p * 4 + 1] = 190;
      rgba[p * 4 + 2] = 190;
      rgba[p * 4 + 3] = 255;
    }
    for (let y = 10; y <= 110; y++) {
      for (let x = 54; x <= 66; x++) {
        const p = y * w + x;
        rgba[p * 4] = 20;
        rgba[p * 4 + 1] = 20;
        rgba[p * 4 + 2] = 20;
      }
    }

    const res = runFissurePipeline(
      cv,
      { data: rgba, width: w, height: h },
      { pxPerCm: 30, fissureTone: FISSURE_TONES.DARK, analyzeSides: false },
    );

    assert.equal(res.ridgeMask.length, w * h);
    assert.equal(res.sideMask.length, w * h);
    for (let p = 0; p < w * h; p++) {
      assert.equal(res.sideMask[p], 0, 'sideMask must be all zeros when analyzeSides is false');
      assert.equal(res.ridgeMask[p], res.fissureMask[p] > 0 ? 0 : 255, 'ridgeMask must be exact complement');
    }
    assert.equal(res.summary.sideAreaCm2, 0);
    assert.ok(res.summary.ridgeAreaCm2 > 0);
  });

  it('analyzeSides=true enforces disjoint full coverage and zero 8-neighbor fissure-ridge contact', () => {
    const w = 180;
    const h = 180;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        const dx = Math.abs(x - 90);
        let v = 195; // ridge
        if (dx <= 7) v = 22; // fissure
        else if (dx <= 28) v = 110; // side
        rgba[p * 4] = v;
        rgba[p * 4 + 1] = v;
        rgba[p * 4 + 2] = v;
        rgba[p * 4 + 3] = 255;
      }
    }

    const res = runFissurePipeline(
      cv,
      { data: rgba, width: w, height: h },
      { pxPerCm: 30, fissureTone: FISSURE_TONES.DARK, analyzeSides: true },
    );

    let ridgeCount = 0;
    let sideCount = 0;
    let fisCount = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        const f = res.fissureMask[p] > 0 ? 1 : 0;
        const r = res.ridgeMask[p] > 0 ? 1 : 0;
        const s = res.sideMask[p] > 0 ? 1 : 0;
        assert.equal(f + r + s, 1, `Pixel (${x},${y}) must belong to exactly one class`);
        fisCount += f;
        ridgeCount += r;
        sideCount += s;

        if (r) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
                assert.equal(
                  res.fissureMask[ny * w + nx],
                  0,
                  `Ridge pixel (${x},${y}) must not touch fissure pixel (${nx},${ny})`,
                );
              }
            }
          }
        }
      }
    }

    assert.ok(fisCount > 0);
    assert.ok(ridgeCount > 0);
    assert.ok(sideCount > 0);
  });

  it('extractRidgeSpinesAndXIndex detects X-crossing on intersecting ridge network', () => {
    const w = 140;
    const h = 140;
    const ridgeData = makeMask(w, h, (plot) => {
      for (let t = 15; t <= 125; t++) {
        const y1 = 70 + 0.18 * (t - 70);
        const y2 = 70 - 0.18 * (t - 70);
        for (let k = -4; k <= 4; k++) {
          plot(t, y1 + k);
          plot(t, y2 + k);
        }
      }
    });
    const ridgeMat = uint8ArrayToMat(cv, ridgeData, w, h);
    try {
      const res = extractRidgeSpinesAndXIndex(cv, ridgeMat, {
        minAreaPx: 50,
        minLenPx: 6,
        lineThickPx: 2,
      });
      assert.ok(res.ridgeSpinePtsList.length >= 2, 'Should extract multiple ridge spine segments');
      assert.ok(res.xIndex >= 1, `X-shaped ridge should yield xIndex >= 1, got ${res.xIndex}`);
      assert.equal(res.ridgeSkeleton.length, w * h);
      assert.equal(res.ridgeSkelMap.length, w * h);
    } finally {
      ridgeMat.delete();
    }
  });
});

describe('Phase 3 Step 2: Depth Geometry, 3D Side Area & Ecological Indices', () => {
  it('projectPointOnPolyline and extractSubsegment clamp to <= 2 cm and handle endpoints', () => {
    const seg = [[10, 20], [10, 80], [40, 140]];
    const pxcm = 30;

    const proj = projectPointOnPolyline(seg, [15, 50]);
    assert.ok(Math.abs(proj.dist - 5) < 1e-6);
    assert.ok(Math.abs(proj.projPt[0] - 10) < 1e-6);
    assert.ok(Math.abs(proj.projPt[1] - 50) < 1e-6);

    const mid = extractSubsegment(seg, [12, 60], 1.0 * pxcm);
    assert.ok(Math.abs(mid.actualLenPx / pxcm - 2.0) < 1e-6);
    assert.equal(mid.subPts.length, 3);

    const nearStart = extractSubsegment(seg, [10, 22], 1.0 * pxcm);
    assert.ok(Math.abs(nearStart.actualLenPx / pxcm - (32 / 30)) < 1e-6);
    assert.equal(nearStart.subPts[0][0], 10);
    assert.equal(nearStart.subPts[0][1], 20);
  });

  it('recalculate3dSideGeometry handles no depths, partial depths, and overlapping depths', () => {
    const pxcm = 30;
    const sideMask = new Uint8Array(240 * 240);
    sideMask.fill(255, 0, 13440);
    const metrics = [
      { id: 1, length_cm: 4.24, mean_width_cm: 0.4, orientation_deg: 85.0 },
      { id: 2, length_cm: 3.50, mean_width_cm: 0.5, orientation_deg: 95.0 },
    ];

    assert.equal(
      recalculate3dSideGeometry({ analyzeSides: false, sideMaskData: sideMask, fissureMetrics: metrics, fissureDepthRecords: [], pxPerCm: pxcm }),
      null,
    );

    const area2d = recalculate3dSideGeometry({
      analyzeSides: true,
      sideMaskData: sideMask,
      fissureMetrics: metrics,
      fissureDepthRecords: [],
      pxPerCm: pxcm,
    });
    assert.ok(Math.abs(area2d - 13440 / 900) < 1e-9);

    const area3d = recalculate3dSideGeometry({
      analyzeSides: true,
      sideMaskData: sideMask,
      fissureMetrics: metrics,
      fissureDepthRecords: [
        { id: 1, depth_cm: 1.2, length_cm: 2.0 },
        { id: 2, depth_cm: 0.8, length_cm: 1.0666666666666667 },
      ],
      pxPerCm: pxcm,
    });
    assert.ok(Math.abs(area3d - 17.84890521039452) < 1e-9);
  });

  it('computeEcologicalIndices matches Python v37 RI, circular std (including 1 vs 179 quirk), and D/W', () => {
    const pxcm = 30;
    const ridgeMask = new Uint8Array(240 * 240);
    ridgeMask.fill(255, 0, 36477);
    const metrics = [
      { id: 1, length_cm: 4.24, mean_width_cm: 0.4, orientation_deg: 85.0 },
      { id: 2, length_cm: 3.50, mean_width_cm: 0.5, orientation_deg: 95.0 },
    ];

    const eco = computeEcologicalIndices({
      ridgeMaskData: ridgeMask,
      estimatedSideArea3dCm2: 17.84890521039452,
      fissureMetrics: metrics,
      fissureDepths: { 1: 1.2, 2: 0.8 },
      imgWidth: 240,
      imgHeight: 240,
      pxPerCm: pxcm,
    });
    assert.equal(eco.rugosityIndex, 0.9122);
    assert.equal(eco.fissureOrientationVector, 5.0);
    assert.equal(eco.depthToWidthRatio, 2.2222);

    const ecoQuirk = computeEcologicalIndices({
      ridgeMaskData: null,
      estimatedSideArea3dCm2: null,
      fissureMetrics: [
        { orientation_deg: 1.0, mean_width_cm: 0.5 },
        { orientation_deg: 179.0, mean_width_cm: 0.5 },
      ],
      fissureDepths: {},
      imgWidth: 100,
      imgHeight: 100,
      pxPerCm: 10,
    });
    assert.equal(ecoQuirk.rugosityIndex, null);
    assert.equal(ecoQuirk.depthToWidthRatio, null);
    assert.ok(ecoQuirk.fissureOrientationVector > 150, 'Undirected 1° and 179° yield large directional circular std');
  });
});
