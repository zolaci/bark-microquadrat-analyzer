import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

import { waitForOpenCV } from '../src/algorithms/opencvLoader.js';
import { extractPatchSpine } from '../js/algorithms/spine_extraction.js';
import { nearestOnPolyline, patchVxItems } from '../js/algorithms/vx_counting.js';
import {
  fissureFootprint,
  reclassifySideIslands,
  smoothClassBorders,
  topAreaMask,
} from '../js/algorithms/area_rules.js';

const require = createRequire(import.meta.url);
const rawCv = require('@techstark/opencv-js');

const GOLDEN_DIR = path.resolve('tests/golden_stage2');

let cv = null;

function loadCases(prefix) {
  if (!fs.existsSync(GOLDEN_DIR)) return [];
  return fs
    .readdirSync(GOLDEN_DIR)
    .filter((f) => f.startsWith(prefix) && f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(GOLDEN_DIR, f), 'utf-8')));
}

function assertSpinesMatch(res, g) {
  assert.equal(res.segments.length, g.segments.length, `${g.name}: segment count ${res.segments.length} vs ${g.segments.length}`);

  const rawDiff = Math.abs(res.angleDeg - g.angle_deg);
  const angleDiff = Math.min(rawDiff, 180.0 - rawDiff);
  assert.ok(angleDiff <= 0.1, `${g.name}: angle diff ${angleDiff} > 0.1 deg`);

  const relAspect = Math.abs(res.aspectRatio - g.aspect_ratio) / Math.max(1e-9, g.aspect_ratio);
  assert.ok(relAspect <= 0.005, `${g.name}: aspect ratio rel diff ${relAspect} > 0.5%`);

  for (let si = 0; si < g.segments.length; si++) {
    const jsSeg = res.segments[si];
    const pySeg = g.segments[si];
    assert.equal(jsSeg.length, pySeg.length, `${g.name} seg[${si}] vertex count: ${jsSeg.length} vs ${pySeg.length}`);
    for (let pi = 0; pi < pySeg.length; pi++) {
      const d = Math.hypot(jsSeg[pi][0] - pySeg[pi][0], jsSeg[pi][1] - pySeg[pi][1]);
      if (d > 1.0 && pi > 0 && pi < pySeg.length - 1 && d <= 1.5) {
        const perp = nearestOnPolyline(jsSeg[pi], pySeg).distance;
        assert.ok(perp <= 0.3, `${g.name} seg[${si}][${pi}] diff ${d} > 1 px (perp=${perp})`);
      } else {
        assert.ok(d <= 1.0, `${g.name} seg[${si}][${pi}] diff ${d} > 1 px`);
      }
    }
  }
}

describe('v50 Stage 2 Golden Reference Tests', () => {
  before(async () => {
    const res = await waitForOpenCV(rawCv);
    cv = res.cv;
  });

  const w4Cases = loadCases('w4_');
  describe('W4: Frame Exits', () => {
    for (const g of w4Cases) {
      it(`${g.name} (${g.w}x${g.h})`, () => {
        const mask = Uint8Array.from(g.mask);
        const res = extractPatchSpine(cv, mask, g.w, g.h, g.min_len_px, g.frame_info, g.pxcm, g.settings);
        assertSpinesMatch(res, g);
      });
    }
  });

  const w5Cases = loadCases('w5_');
  describe('W5: Side Branches', () => {
    for (const g of w5Cases) {
      it(`${g.name} (${g.w}x${g.h})`, () => {
        const mask = Uint8Array.from(g.mask);
        const t0 = performance.now();
        const res = extractPatchSpine(cv, mask, g.w, g.h, g.min_len_px, g.frame_info, g.pxcm, g.settings);
        const elapsed = performance.now() - t0;
        if (g.name === 'w5_large_fs_gt1') {
          console.log(`[TIMING] extractPatchSpine ${g.name} (${g.w}x${g.h}, fs>1): ${elapsed.toFixed(2)} ms`);
        }
        assertSpinesMatch(res, g);
      });
    }

    it('Timing benchmark: extractPatchSpine 600x300 curved patch', () => {
      const w = 600;
      const h = 300;
      const mask = new Uint8Array(w * h);
      for (let x = 20; x < 580; x++) {
        const cy = Math.round(150 + 80 * Math.sin(((x - 20) / 560) * Math.PI * 1.5));
        for (let dy = -14; dy <= 14; dy++) {
          for (let dx = -14; dx <= 14; dx++) {
            if (dx * dx + dy * dy <= 196) {
              const px = x + dx;
              const py = cy + dy;
              if (px >= 0 && px < w && py >= 0 && py < h) {
                mask[py * w + px] = 255;
              }
            }
          }
        }
      }
      const t0 = performance.now();
      const res = extractPatchSpine(cv, mask, w, h, 10, [20, 20, 700, 700], 30.0);
      const elapsed = performance.now() - t0;
      console.log(`[TIMING] extractPatchSpine 600x300 curved patch: ${elapsed.toFixed(2)} ms (segs: ${res.segments.length})`);
      assert.equal(res.segments.length, 1);
      assert.ok(elapsed < 5000);
    });
  });

  const w6Cases = loadCases('w6_');
  describe('W6: V / X Counting', () => {
    for (const g of w6Cases) {
      it(`${g.name} (V=${g.n_v}, X=${g.n_x})`, () => {
        const res = patchVxItems(g.segments, g.pxcm, g.settings);
        assert.equal(res.nV, g.n_v, `${g.name}: nV ${res.nV} vs ${g.n_v}`);
        assert.equal(res.nX, g.n_x, `${g.name}: nX ${res.nX} vs ${g.n_x}`);
        assert.equal(res.records.length, g.records.length, `${g.name}: records length`);

        for (let ri = 0; ri < g.records.length; ri++) {
          const jr = res.records[ri];
          const pr = g.records[ri];
          assert.equal(jr.kind, pr.kind, `${g.name} rec[${ri}] kind`);
          assert.equal(jr.points.length, pr.points.length, `${g.name} rec[${ri}] points len`);
          for (let pi = 0; pi < pr.points.length; pi++) {
            const d = Math.hypot(jr.points[pi][0] - pr.points[pi][0], jr.points[pi][1] - pr.points[pi][1]);
            assert.ok(d <= 0.01, `${g.name} rec[${ri}] pt[${pi}] diff ${d} > 0.01`);
          }
          assert.equal(jr.arms.length, pr.arms.length, `${g.name} rec[${ri}] arms len`);
          for (let ai = 0; ai < pr.arms.length; ai++) {
            const ja = jr.arms[ai];
            const pa = pr.arms[ai];
            assert.equal(ja.length, pa.length, `${g.name} rec[${ri}] arm[${ai}] len`);
            for (let ki = 0; ki < pa.length; ki++) {
              const d = Math.hypot(ja[ki][0] - pa[ki][0], ja[ki][1] - pa[ki][1]);
              assert.ok(d <= 0.5, `${g.name} rec[${ri}] arm[${ai}][${ki}] diff ${d} > 0.5`);
            }
          }
        }
      });
    }
  });

  const w7aCases = loadCases('w7a_');
  describe('W7a: Pure Area Functions', () => {
    const jaccard = (a, b) => {
      let inter = 0;
      let uni = 0;
      for (let i = 0; i < a.length; i++) {
        const av = a[i] > 0;
        const bv = b[i] > 0;
        if (av && bv) inter++;
        if (av || bv) uni++;
      }
      return uni === 0 ? 1.0 : inter / uni;
    };

    for (const g of w7aCases) {
      it(`${g.name}`, () => {
        if (g.op === 'reclassify_side_islands') {
          const r = Uint8Array.from(g.ridge_in);
          const f = Uint8Array.from(g.fissure_in);
          const s = Uint8Array.from(g.side_in);
          reclassifySideIslands(cv, r, f, s, g.w, g.h, g.min_contact_px);
          assert.deepEqual(Array.from(r), g.ridge_out);
          assert.deepEqual(Array.from(f), g.fissure_out);
          assert.deepEqual(Array.from(s), g.side_out);
        } else if (g.op === 'top_area_mask') {
          const p = Float32Array.from(g.p);
          const valid = Uint8Array.from(g.valid);
          const outAll = topAreaMask(p, g.target_all);
          const outVal = topAreaMask(p, g.target_valid, valid);
          assert.deepEqual(Array.from(outAll), g.out_all);
          assert.deepEqual(Array.from(outVal), g.out_valid);
        } else if (g.op === 'smooth_class_borders') {
          const fisIn = Uint8Array.from(g.fissure_in);
          const ridIn = Uint8Array.from(g.ridge_in);
          const sidIn = Uint8Array.from(g.side_in);
          const fp = fissureFootprint(
            cv, fisIn, g.w, g.h, g.fissure_spines, g.line_thick_px, g.border_smoothing_cm, g.pxcm,
          );
          assert.ok(jaccard(fp, g.footprint_out) >= 0.999, `footprint jaccard ${jaccard(fp, g.footprint_out)}`);

          const res = smoothClassBorders(cv, {
            fissureMask: fisIn,
            ridgeMask: ridIn,
            sideMask: sidIn,
            w: g.w,
            h: g.h,
            fissureSpinePts: g.fissure_spines,
            ridgeSpinePtsList: g.ridge_spines,
            analyzeSides: g.analyze_sides,
            lineThickPx: g.line_thick_px,
            pxcm: g.pxcm,
            borderSmoothingCm: g.border_smoothing_cm,
          });
          assert.ok(jaccard(res.fissureMask, g.fissure_out) >= 0.999, `fissure jaccard ${jaccard(res.fissureMask, g.fissure_out)}`);
          assert.ok(jaccard(res.ridgeMask, g.ridge_out) >= 0.999, `ridge jaccard ${jaccard(res.ridgeMask, g.ridge_out)}`);
          assert.ok(jaccard(res.sideMask, g.side_out) >= 0.999, `side jaccard ${jaccard(res.sideMask, g.side_out)}`);
        }
      });
    }
  });
});
