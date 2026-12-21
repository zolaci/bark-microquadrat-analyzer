import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

import { waitForOpenCV } from '../src/algorithms/opencvLoader.js';
import {
  SPINE_CENTER_POWER,
  SPINE_FRAME_TOL_PX,
} from '../js/config/spine_settings.js';
import {
  spineDijkstra,
  spineDt,
  spineFarthest,
  spineSweep,
  spineTrace,
} from '../js/algorithms/spine_core.js';
import {
  spineFrameRuns,
  spineSnapToFrame,
} from '../js/algorithms/frame_runs.js';
import {
  extractPatchSpine,
} from '../js/algorithms/spine_extraction.js';

const require = createRequire(import.meta.url);
const rawCv = require('@techstark/opencv-js');

const GOLDEN_DIR = path.resolve('tests/golden');
const goldenFiles = fs.readdirSync(GOLDEN_DIR).filter((f) => f.endsWith('.json')).sort();

let cv = null;

describe('v50 Stage 1 (W1 + W2 + W3) Golden Reference Tests', () => {
  before(async () => {
    const res = await waitForOpenCV(rawCv);
    cv = res.cv;
  });

  for (const file of goldenFiles) {
    const g = JSON.parse(fs.readFileSync(path.join(GOLDEN_DIR, file), 'utf-8'));

    describe(`Case: ${g.name} (${g.w}x${g.h})`, () => {
      const mask = Uint8Array.from(g.mask);
      const maskBin = new Uint8Array(mask.length);
      for (let i = 0; i < mask.length; i++) maskBin[i] = mask[i] > 0 ? 1 : 0;

      it('W1: sweep, farthest, dt, dijkstra, and trace match Python reference', () => {
        const d0 = spineSweep(maskBin, g.w, g.h, [g.w1.seed]);
        for (let i = 0; i < d0.length; i++) {
          const exp = g.w1.sweep0[i];
          if (exp === null) {
            assert.equal(Number.isFinite(d0[i]), false, `sweep0[${i}] expected Inf`);
          } else {
            assert.ok(Math.abs(d0[i] - exp) <= 1e-9, `sweep0[${i}]: ${d0[i]} vs ${exp}`);
          }
        }

        const fA = spineFarthest(d0, g.w);
        assert.deepEqual(fA.point, g.w1.tip_a, 'tip_a must match Python');

        const dA = spineSweep(maskBin, g.w, g.h, [fA.point]);
        for (let i = 0; i < dA.length; i++) {
          const exp = g.w1.sweep_a[i];
          if (exp === null) {
            assert.equal(Number.isFinite(dA[i]), false, `sweep_a[${i}] expected Inf`);
          } else {
            assert.ok(Math.abs(dA[i] - exp) <= 1e-9, `sweep_a[${i}]: ${dA[i]} vs ${exp}`);
          }
        }

        const fB = spineFarthest(dA, g.w);
        assert.deepEqual(fB.point, g.w1.tip_b, 'tip_b must match Python');
        assert.ok(Math.abs(fB.dist - g.w1.geo_len) <= 1e-9, 'geo_len within 1e-9');

        const dt = spineDt(cv, maskBin, g.w, g.h, g.w2.open_flags);
        for (let i = 0; i < dt.length; i++) {
          assert.ok(Math.abs(dt[i] - g.w1.dt[i]) <= 1e-4, `dt[${i}]: ${dt[i]} vs ${g.w1.dt[i]}`);
        }

        // Centre cost using Python's dt so we test spineDijkstra to < 1e-9 independently of OpenCV version dt diff
        const cost = new Float64Array(g.w1.dt.length);
        let maxC = 0.0;
        for (let i = 0; i < g.w1.dt.length; i++) {
          const rc = 1.0 / Math.pow(g.w1.dt[i] + 0.5, SPINE_CENTER_POWER);
          cost[i] = rc;
          if (rc > maxC) maxC = rc;
        }
        for (let i = 0; i < g.w1.dt.length; i++) {
          cost[i] = 0.02 + cost[i] / maxC;
        }

        const { dist: dijkDist, parent } = spineDijkstra(
          maskBin, g.w, g.h, cost, [g.w1.end_a], g.w1.end_b, true,
        );
        const endIdx = g.w1.end_b[1] * g.w + g.w1.end_b[0];
        assert.ok(
          Math.abs(dijkDist[endIdx] - g.w1.dijkstra_dist_at_end_b) <= 1e-9,
          `dijkstra dist: ${dijkDist[endIdx]} vs ${g.w1.dijkstra_dist_at_end_b}`,
        );

        const path = spineTrace(parent, g.w, g.w1.end_b);
        assert.deepEqual(path, g.w1.dijkstra_path, 'dijkstra_path must be IDENTICAL');
      });

      it('W2: frame runs and snapping match Python reference identically', () => {
        const runsAll = spineFrameRuns(maskBin, g.w, g.h, g.w2.flags, SPINE_FRAME_TOL_PX);
        assert.deepEqual(runsAll, g.w2.runs_all, 'runs_all must be IDENTICAL');

        const runs = runsAll.filter((r) => !r.hug);
        const snapA = spineSnapToFrame(g.w1.tip_a, runs, g.w, g.h, SPINE_FRAME_TOL_PX);
        const snapB = spineSnapToFrame(g.w1.tip_b, runs, g.w, g.h, SPINE_FRAME_TOL_PX);

        const normSnap = (s) => (s === null ? null : { side: s.side, a: s.a, b: s.b, center: s.center });
        assert.deepEqual(normSnap(snapA), g.w2.snap_a, 'snap_a must match');
        assert.deepEqual(normSnap(snapB), g.w2.snap_b, 'snap_b must match');
      });

      it('W3: extractPatchSpine segments, angle, and aspect ratio match Python reference', () => {
        const res = extractPatchSpine(cv, mask, g.w, g.h, g.min_len_px, g.frame_info, 0, { SPINE_MAX_BRANCHES: 0 });
        assert.equal(res.segments.length, g.w3.segments.length, 'segment count must match');

        // Angle within 0.1 deg (accounting for 0/180 wraparound)
        const rawDiff = Math.abs(res.angleDeg - g.w3.angle_deg);
        const angleDiff = Math.min(rawDiff, 180.0 - rawDiff);
        assert.ok(angleDiff <= 0.1, `angle diff ${angleDiff} > 0.1 deg`);

        // Aspect ratio within 0.5%
        const relAspect = Math.abs(res.aspectRatio - g.w3.aspect_ratio) / Math.max(1e-9, g.w3.aspect_ratio);
        assert.ok(relAspect <= 0.005, `aspect ratio rel diff ${relAspect} > 0.5%`);

        // Every point within 1 pixel of Python
        for (let si = 0; si < g.w3.segments.length; si++) {
          const jsSeg = res.segments[si];
          const pySeg = g.w3.segments[si];
          assert.equal(jsSeg.length, pySeg.length, `seg[${si}] vertex count: ${jsSeg.length} vs ${pySeg.length}`);
          for (let pi = 0; pi < pySeg.length; pi++) {
            const d = Math.hypot(jsSeg[pi][0] - pySeg[pi][0], jsSeg[pi][1] - pySeg[pi][1]);
            assert.ok(d <= 1.0, `seg[${si}][${pi}] diff ${d} > 1 px`);
          }
        }
      });
    });
  }

  it('Timing benchmark: 600x300 curved patch centred path (W1 only)', () => {
    const w = 600;
    const h = 300;
    const mask = new Uint8Array(w * h);
    const xs = [];
    const ys = [];
    for (let x = 20; x < 580; x++) {
      const cy = Math.round(150 + 80 * Math.sin(((x - 20) / 560) * Math.PI * 1.5));
      for (let dy = -14; dy <= 14; dy++) {
        for (let dx = -14; dx <= 14; dx++) {
          if (dx * dx + dy * dy <= 196) {
            const px = x + dx;
            const py = cy + dy;
            if (px >= 0 && px < w && py >= 0 && py < h) {
              mask[py * w + px] = 1;
            }
          }
        }
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (mask[y * w + x] > 0) {
          xs.push(x);
          ys.push(y);
        }
      }
    }

    const t0 = performance.now();
    const dt = spineDt(cv, mask, w, h, [false, false, false, false]);
    const cost = new Float64Array(w * h);
    let maxC = 0.0;
    for (let i = 0; i < cost.length; i++) {
      const rc = 1.0 / Math.pow(dt[i] + 0.5, SPINE_CENTER_POWER);
      cost[i] = rc;
      if (rc > maxC) maxC = rc;
    }
    for (let i = 0; i < cost.length; i++) cost[i] = 0.02 + cost[i] / maxC;

    const mid = xs.length >> 1;
    const d0 = spineSweep(mask, w, h, [[xs[mid], ys[mid]]]);
    const tipA = spineFarthest(d0, w).point;
    const dA = spineSweep(mask, w, h, [tipA]);
    const tipB = spineFarthest(dA, w).point;
    const { parent } = spineDijkstra(mask, w, h, cost, [tipA], tipB, true);
    const path = spineTrace(parent, w, tipB);
    const elapsedMs = performance.now() - t0;

    console.log(`[TIMING] 600x300 curved patch W1 centred path: ${elapsedMs.toFixed(2)} ms (path pts: ${path.length})`);
    assert.ok(path.length > 400);
    assert.ok(elapsedMs < 5000);
  });
});
