import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

import { waitForOpenCV } from '../src/algorithms/opencvLoader.js';
import { runFissurePipeline } from '../src/algorithms/fissurePipeline.js';
import { runFissurePipelineV50 } from '../js/pipeline/analysis_v50.js';
import { V50_HEADERS as CSV_HEADERS, buildCsvRow, parseCsv } from '../src/io/csv.js';
import { buildSessionJson, decodeBarkArchive } from '../src/io/session.js';
import JSZip from 'jszip';

const require = createRequire(import.meta.url);
const rawCv = require('@techstark/opencv-js');

const PIPELINE_GOLDEN_DIR = path.resolve('tests/golden_pipeline');

let cv = null;

function jaccard(a, b) {
  let inter = 0;
  let uni = 0;
  for (let i = 0; i < a.length; i++) {
    const av = a[i] > 0;
    const bv = b[i] > 0;
    if (av && bv) inter++;
    if (av || bv) uni++;
  }
  return uni === 0 ? 1.0 : inter / uni;
}

function loadPipelineCases() {
  return fs
    .readdirSync(PIPELINE_GOLDEN_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(PIPELINE_GOLDEN_DIR, f), 'utf-8')));
}

describe('v50 Stage 3 Golden & Unit Tests', () => {
  before(async () => {
    const res = await waitForOpenCV(rawCv);
    cv = res.cv;
  });

  const pipelineCases = loadPipelineCases();
  describe('W7: Pipeline Integration', () => {
    for (const g of pipelineCases) {
      it(`${g.name} (${g.w}x${g.h}, tone=${g.tone}, sides=${g.analyze_sides})`, () => {
        const rgba = Uint8ClampedArray.from(g.rgba);
        const options = {};
        if (g.analyze_sides && g.pre_island_ridge_mask && g.pre_island_side_mask) {
          options.injectRidgeSide = {
            ridgeMask: Uint8Array.from(g.pre_island_ridge_mask),
            sideMask: Uint8Array.from(g.pre_island_side_mask),
          };
        }

        const t0 = performance.now();
        const res = runFissurePipelineV50(
          cv,
          { data: rgba, width: g.w, height: g.h },
          {
            pxPerCm: g.pxcm,
            fissureTone: g.tone,
            kernelCm: g.params.kernelCm,
            minAreaCm2: g.params.minAreaCm2,
            minLineLengthCm: g.params.minSpineLengthCm,
            analyzeSides: g.analyze_sides,
            settings: g.settings,
          },
          null,
          options,
        );
        const elapsed = performance.now() - t0;
        console.log(`[TIMING] W7 ${g.name}: ${elapsed.toFixed(2)} ms`);

        // 1. All 6 V/X numbers IDENTICAL
        assert.equal(res.vIndex, g.v_index, 'vIndex');
        assert.equal(res.xIndex, g.x_index, 'xIndex');
        assert.equal(res.vIndexFissure, g.v_index_fissure, 'vIndexFissure');
        assert.equal(res.xIndexFissure, g.x_index_fissure, 'xIndexFissure');
        assert.equal(res.vIndexRidge, g.v_index_ridge, 'vIndexRidge');
        assert.equal(res.xIndexRidge, g.x_index_ridge, 'xIndexRidge');

        // 2. Fissure count, ids, area_cm2 exact, length_cm within 1%
        assert.equal(res.fissureMetrics.length, g.fissure_metrics.length, 'fissure count');
        for (let i = 0; i < g.fissure_metrics.length; i++) {
          const jm = res.fissureMetrics[i];
          const pm = g.fissure_metrics[i];
          assert.equal(jm.id, pm.id, `fissure[${i}].id`);
          assert.equal(jm.area_cm2, pm.area_cm2, `fissure[${i}].area_cm2`);
          const relLen = Math.abs(jm.length_cm - pm.length_cm) / Math.max(1e-9, pm.length_cm);
          assert.ok(relLen <= 0.01, `fissure[${i}].length_cm: ${jm.length_cm} vs ${pm.length_cm}`);
        }

        // 3. Fissure fissureBottoms
        for (const [fid, pSegs] of Object.entries(g.fissure_spine_pts)) {
          const jSegs = res.fissureBottomPts[Number(fid)];
          assert.ok(jSegs, `missing fissureBottomPts[${fid}]`);
          assert.equal(jSegs.length, pSegs.length, `fissure[${fid}] seg count`);
          for (let si = 0; si < pSegs.length; si++) {
            assert.equal(jSegs[si].length, pSegs[si].length, `fissure[${fid}] seg[${si}] vertex count`);
            for (let pi = 0; pi < pSegs[si].length; pi++) {
              const d = Math.hypot(jSegs[si][pi][0] - pSegs[si][pi][0], jSegs[si][pi][1] - pSegs[si][pi][1]);
              assert.ok(d <= 1.0, `fissure[${fid}] seg[${si}][${pi}] diff ${d} > 1 px`);
            }
          }
        }

        // 4. Ridge fissureBottoms
        assert.equal(res.ridgeTopPtsList.length, g.ridge_spine_pts.length, 'ridge top count');
        for (let si = 0; si < g.ridge_spine_pts.length; si++) {
          const jSeg = res.ridgeTopPtsList[si];
          const pSeg = g.ridge_spine_pts[si];
          assert.equal(jSeg.length, pSeg.length, `ridge seg[${si}] vertex count`);
          for (let pi = 0; pi < pSeg.length; pi++) {
            const d = Math.hypot(jSeg[pi][0] - pSeg[pi][0], jSeg[pi][1] - pSeg[pi][1]);
            assert.ok(d <= 1.0, `ridge seg[${si}][${pi}] diff ${d} > 1 px`);
          }
        }

        // 5. vx_records: count, kind, cls, label, points within 0.5 px
        assert.equal(res.vxRecords.length, g.vx_records.length, 'vx_records count');
        for (let ri = 0; ri < g.vx_records.length; ri++) {
          const jr = res.vxRecords[ri];
          const pr = g.vx_records[ri];
          assert.equal(jr.id, pr.id, `vx[${ri}].id`);
          assert.equal(jr.cls, pr.cls, `vx[${ri}].cls`);
          assert.equal(jr.kind, pr.kind, `vx[${ri}].kind`);
          assert.equal(jr.label, pr.label, `vx[${ri}].label`);
          assert.equal(jr.points.length, pr.points.length, `vx[${ri}].points len`);
          for (let pi = 0; pi < pr.points.length; pi++) {
            const d = Math.hypot(jr.points[pi][0] - pr.points[pi][0], jr.points[pi][1] - pr.points[pi][1]);
            assert.ok(d <= 0.5, `vx[${ri}] pt[${pi}] diff ${d} > 0.5 px`);
          }
        }

        // 6. Final masks Jaccard >= 0.999
        const jFis = jaccard(res.fissureMask, g.fissure_mask);
        const jRid = jaccard(res.ridgeMask, g.ridge_mask);
        const jSid = jaccard(res.sideMask, g.side_mask);
        assert.ok(jFis >= 0.999, `fissureMask Jaccard ${jFis}`);
        assert.ok(jRid >= 0.999, `ridgeMask Jaccard ${jRid}`);
        assert.ok(jSid >= 0.999, `sideMask Jaccard ${jSid}`);
      });
    }

    it('v37 fallback works when useV50=false', () => {
      const g = pipelineCases[0];
      const rgba = Uint8ClampedArray.from(g.rgba);
      const res = runFissurePipeline(
        cv,
        { data: rgba, width: g.w, height: g.h },
        {
          pxPerCm: g.pxcm,
          fissureTone: g.tone,
          useV50: false,
        },
      );
      assert.equal(res.analysisVersion, undefined);
      assert.ok(res.fissureMetrics.length > 0);
    });
  });

  describe('W8: Outputs (CSV 38 cols & .bark session)', () => {
    it('CSV_HEADERS has 38 columns in exact Python v50 order and matches python_v50_sample.csv', () => {
      assert.equal(CSV_HEADERS.length, 38);
      const pyCsvPath = path.join(PIPELINE_GOLDEN_DIR, 'python_v50_sample.csv');
      const pyRows = parseCsv(fs.readFileSync(pyCsvPath, 'utf-8'));
      assert.deepEqual(pyRows[0], CSV_HEADERS);

      const g = pipelineCases.find((c) => c.name === 'case_b_rb_sides_on');
      const ridgeMask = Uint8Array.from(g.ridge_mask);
      const sideMask = Uint8Array.from(g.side_mask);
      const row = buildCsvRow({
        imageInfo: { filename: 'synthetic_bark.png', width: g.w, height: g.h },
        imageData: { width: g.w, height: g.h },
        pxPerCm: g.pxcm,
        metadata: {
          id: 'SYN01', species: 'Quercus', circumference_cm: '120',
          dbh_cm: '38.2', bark_thickness_mm: '15', orientation: 'North', comment: 'synthetic',
        },
        analysis: {
          fissureMetrics: g.fissure_metrics,
          ridgeMask: { data: ridgeMask, width: g.w, height: g.h },
          sideMask: { data: sideMask, width: g.w, height: g.h },
          fissureDepths: {},
          xIndex: g.x_index,
          vIndex: g.v_index,
          vIndexFissure: g.v_index_fissure,
          xIndexFissure: g.x_index_fissure,
          vIndexRidge: g.v_index_ridge,
          xIndexRidge: g.x_index_ridge,
          fissureOrientationVector: Number(pyRows[1][36]),
        },
      });
      assert.equal(row.length, 38);
      for (let i = 0; i < 38; i++) {
        if (typeof row[i] === 'number') {
          assert.equal(row[i], Number(pyRows[1][i]), `CSV col[${i}] (${CSV_HEADERS[i]}): ${row[i]} vs ${pyRows[1][i]}`);
        } else {
          assert.equal(String(row[i]), String(pyRows[1][i]), `CSV col[${i}] (${CSV_HEADERS[i]}): ${row[i]} vs ${pyRows[1][i]}`);
        }
      }
    });

    const readPngDims = (bytes) => {
      const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      return { width: dv.getUint32(16), height: dv.getUint32(20) };
    };
    const nodeDecodeImage = async (bytes) => {
      const { width: w, height: h } = readPngDims(bytes);
      return { element: null, objectUrl: null, imageData: { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) } };
    };
    const nodeDecodeMask = async (bytes) => {
      const { width: w, height: h } = readPngDims(bytes);
      return { width: w, height: h, data: new Uint8Array(w * h) };
    };

    it('loads python_v50_sample.bark and restores all 6 V/X indices and vx_records', async () => {
      const pyBarkPath = path.join(PIPELINE_GOLDEN_DIR, 'python_v50_sample.bark');
      const buf = fs.readFileSync(pyBarkPath);
      const restored = await decodeBarkArchive(buf, { decodeImage: nodeDecodeImage, decodeMask: nodeDecodeMask });
      const g = pipelineCases.find((c) => c.name === 'case_b_rb_sides_on');

      assert.equal(restored.analysis.vIndex, g.v_index);
      assert.equal(restored.analysis.xIndex, g.x_index);
      assert.equal(restored.analysis.vIndexFissure, g.v_index_fissure);
      assert.equal(restored.analysis.xIndexFissure, g.x_index_fissure);
      assert.equal(restored.analysis.vIndexRidge, g.v_index_ridge);
      assert.equal(restored.analysis.xIndexRidge, g.x_index_ridge);
      assert.equal(restored.analysis.vxRecords.length, g.vx_records.length);
      assert.equal(restored.analysis.fissureMetrics.length, g.fissure_metrics.length);
    });

    it('loads a v37-style .bark archive without new v50 fields using safe defaults', async () => {
      const pyBarkPath = path.join(PIPELINE_GOLDEN_DIR, 'python_v50_sample.bark');
      const zip = await JSZip.loadAsync(fs.readFileSync(pyBarkPath));
      const sess = JSON.parse(await zip.file('session.json').async('string'));
      delete sess.v_index_fissure;
      delete sess.x_index_fissure;
      delete sess.v_index_ridge;
      delete sess.x_index_ridge;
      delete sess.vx_records;
      zip.file('session.json', JSON.stringify(sess));
      const v37Buf = await zip.generateAsync({ type: 'uint8array' });

      const restored = await decodeBarkArchive(v37Buf, { decodeImage: nodeDecodeImage, decodeMask: nodeDecodeMask });
      assert.equal(restored.analysis.vIndexFissure, 0);
      assert.equal(restored.analysis.xIndexFissure, 0);
      assert.equal(restored.analysis.vIndexRidge, 0);
      assert.equal(restored.analysis.xIndexRidge, 0);
      assert.deepEqual(restored.analysis.vxRecords, []);
      assert.equal(restored.analysis.analysisVersion, null);
    });

    it('buildSessionJson includes v50 fields, analysis_version, and 13 spine_settings', () => {
      const g = pipelineCases[0];
      const sess = buildSessionJson({
        pxPerCm: g.pxcm,
        imageInfo: { filename: 'syn.png' },
        fissureTone: g.tone,
        params: { analyzeSides: false, kernelCm: 0.05, minAreaCm2: 0.15, minLineLengthCm: 0.05 },
        overlays: { fissures: true, ridge: true, side: true, fissureBottoms: true },
        metadata: {},
        analysis: {
          fissureMetrics: g.fissure_metrics,
          fissureBottomPts: g.fissure_spine_pts,
          ridgeTopPtsList: g.ridge_spine_pts,
          vIndex: g.v_index,
          xIndex: g.x_index,
          vIndexFissure: g.v_index_fissure,
          xIndexFissure: g.x_index_fissure,
          vIndexRidge: g.v_index_ridge,
          xIndexRidge: g.x_index_ridge,
          vxRecords: g.vx_records,
        },
      }, g.w, g.h);

      assert.equal(sess.version, '32.0');
      assert.equal(sess.analysis_version, 'v50-web');
      assert.equal(Object.keys(sess.spine_settings).length, 13);
      assert.equal(sess.v_index_fissure, g.v_index_fissure);
      assert.equal(sess.vx_records.length, g.vx_records.length);
    });
  });
});
