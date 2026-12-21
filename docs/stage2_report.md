# Stage 2 Report — v37→v50 Port (W4 + W5 + W6 + W7a)

**Date:** 2026-12-21  
**Reference:** `microquadrat_analyzer_-_ridge_detection_v50.py`  
**Scope:** Stages **W4** (Frame Exits), **W5** (Side Branches), **W6** (V / X Counting), and **W7a** (Pure Area Functions). No pipeline or UI wiring was performed, and `src/` and Python reference files were left untouched.

---

## 1. Implemented Modules & Exported Signatures

### W4 + W5 — `js/algorithms/spine_extraction.js`
- **`isLineInMask(p1, p2, mask, w, h) => boolean`** *(unchanged from Stage 1)*
- **`extractPatchSpine(cv, compCrop, w, h, minLenPx, frameInfo = null, pxcm = 0, settings = null) => { segments: Array<Array<[number, number]>>, angleDeg: number, aspectRatio: number }`**
  - **W4 (block `3b`):** Active when `SPINE_MAX_BRANCHES > 0`, `SPINE_FRAME_EXIT_MIN_CM > 0`, and `runs.length > 0`. Computes `exit_min = max(6.0, SPINE_FRAME_EXIT_MIN_CM * pxcm)` (or `max(6.0, 0.5 * minLenPx)` if `pxcm <= 0`), sorts qualifying runs longest-first, caps at `SPINE_MAX_FRAME_ARMS`, skips runs already touched by `spineMask`, routes centred paths from `spineMask`, extends free ends (checked against `runsAll`) within `4.0 px`, or adds reversed exit-to-spine branches, updating `rawPaths`, `spineMask`, `extraSources`, and `usedRuns`.
  - **W5 (block `4`):** Computes reduction factor `fs = max(1, ceil(sqrt(fgCount / SPINE_BRANCH_SEARCH_PIXELS)))`. When `fs > 1`, shrinks `mask * 255` with `cv.INTER_AREA` (`>= 96` threshold), recomputes `tolC`, `runsC`, `dtC`, and `costC`. Runs up to `SPINE_MAX_BRANCHES * 2` sweep/Dijkstra attempts, evaluates `protrusion >= max(minBranch, SPINE_BRANCH_ELONGATION * armWidth)` with `numpy.median`-compatible even-count averaging, covers rejected candidates with radius `max(dmaxC * 0.6, 2.0)`, and re-routes accepted branches at full resolution when `fs > 1`.

### W6 — `js/algorithms/vx_counting.js`
- **`nearestOnPolyline(pt, poly) => { distance: number, point: [number, number], dEnd: number }`**
- **`spineJunctions(segs, attachTol, mergePx) => Array<{ x: number, y: number, nBranches: number, ids: Set<number> }>`**
- **`vxItems(nodes, xTolPx, vExcludesX = true) => { nV: number, nX: number, items: Array<{ kind: 'V'|'X', points: Array<[number, number]>, ids: Set<number> }> }`**
- **`countVX(nodes, xTolPx, vExcludesX = true) => { nV: number, nX: number }`**
- **`spineArmsNear(lines, ids, points, radiusPx) => Array<Array<[number, number]>>`**
- **`patchVxItems(segs, pxcm, settings = null) => { nV: number, nX: number, records: Array<{ kind: 'V'|'X', points: Array<[number, number]>, arms: Array<Array<[number, number]>> }> }`**

### W7a — `js/algorithms/area_rules.js`
- **`reclassifySideIslands(cv, ridgeMask, fissureMask, sideMask, w, h, minContactPx = 4) => void`** *(modifies masks in place; 5×5 ellipse dilation; snapshot decisions)*
- **`topAreaMask(p, target, valid = null) => Uint8Array`** *(0/1 mask with `>= threshold` semantics)*
- **`fissureFootprint(cv, fissureMask, w, h, fissureSpinePts, lineThickPx, borderSmoothingCm = BORDER_SMOOTHING_CM, pxcm = 0) => Uint8Array|null`**
- **`smoothClassBorders(cv, { fissureMask, ridgeMask, sideMask, w, h, fissureSpinePts, ridgeSpinePtsList, analyzeSides, lineThickPx, pxcm, borderSmoothingCm = BORDER_SMOOTHING_CM }) => { fissureMask: Uint8Array, ridgeMask: Uint8Array, sideMask: Uint8Array }`**

---

## 2. Golden Reference Test Results (`tests/v50_stage2.test.js`)

Generated from Python v50 via `tools/make_golden_stage2.py` into `tests/golden_stage2/*.json`.

| Stage | Case | Details | Status |
|---|---|---|---|
| W4 | `w4_m_top_3arms` | 90×60, 3 top exits (`pxcm=30`) | **PASS** |
| W4 | `w4_m_top_3arms_exit0` | 90×60, `SPINE_FRAME_EXIT_MIN_CM=0` | **PASS** |
| W4 | `w4_wide_short_exit` | 90×60, wide short top exit | **PASS** |
| W4 | `w4_small_exit_below_min` | 90×60, 5 px exit < 9 px min | **PASS** |
| W4 | `w4_extend_free_end` | 90×40, free end near exit | **PASS** |
| W4 | `w4_new_branch_exit` | 90×50, mid-bar exit (new branch) | **PASS** |
| W4 | `w4_max_arms_override` | 130×60, 5 exits, `SPINE_MAX_FRAME_ARMS=2` | **PASS** |
| W4 | `w4_two_sides` | 80×70, left + top exits | **PASS** |
| W4 | `w4_two_sides_exit0` | 80×70, `SPINE_FRAME_EXIT_MIN_CM=0` | **PASS** |
| W5 | `w5_y_shape_exit0` / `_default` | 100×100, Y shape (2 segs) | **PASS** |
| W5 | `w5_v_shape_exit0` / `_default` | 90×90, V shape (1 seg) | **PASS** |
| W5 | `w5_inv_v_shape_exit0` / `_default` | 90×90, inverted V (1 seg) | **PASS** |
| W5 | `w5_x_shape_exit0` / `_default` | 100×100, X shape (3 segs) | **PASS** |
| W5 | `w5_plus_shape_exit0` / `_default` | 100×100, + shape (3 segs) | **PASS** |
| W5 | `w5_bar_small_bump` | 100×60, no branch | **PASS** |
| W5 | `w5_wide_blob` | 100×80, no branch | **PASS** |
| W5 | `w5_five_arms` | 140×140, 5 arms capped at 3 branches (4 segs) | **PASS** |
| W5 | `w5_large_fs_gt1` | 360×320, `fs > 1` reduced copy (3 segs) | **PASS** |
| W5 | `w5_large_fs_gt1_exit` | 360×320, `fs > 1` with frame exits (4 segs) | **PASS** |
| W6 | `w6_from_w5_*` (8 cases) | Python W5 spines → V/X/records/arms | **PASS** |
| W6 | `w6_hand_y`, `w6_hand_h_shape`, `w6_hand_t_junctions`, `w6_hand_end_touch_only` | Hand-made Y, H, T, end-touch | **PASS** |
| W6 | `w6_hand_two_v_03cm`, `w6_hand_two_v_07cm` | 0.3 cm (1 X) vs 0.7 cm (2 V) | **PASS** |
| W6 | `w6_hand_plus_excl_true` / `_false`, `w6_hand_three_v_excl_true` / `_false` | `SPINE_V_EXCLUDES_X` true vs false | **PASS** |
| W7a | `w7a_reclassify_islands` | 120×120 exact mask match | **PASS** |
| W7a | `w7a_top_area_mask` | 120×120 exact mask match (with/without `valid`) | **PASS** |
| W7a | `w7a_smooth_sides_true` / `_false` | 120×120 footprint + border smoothing (Jaccard ≥ 0.999) | **PASS** |

- **Stage 2 Suite:** `47 / 47` tests passed (`tests/v50_stage2.test.js`).
- **Full Repository Suite (`npm test`):** `116 / 116` tests passed across all 24 suites (including all 37 Stage 1 tests).

---

## 3. Timing Benchmarks

- **`extractPatchSpine` on 600 × 300 curved patch:** **93.11 ms** (1 segment).
- **`extractPatchSpine` on 360 × 320 large branching patch (`w5_large_fs_gt1`, `fs > 1`):** **128.73 ms** (3 segments).

---

## 4. Deviations from Python & Reasons

1. **`w5_five_arms` `approxPolyDP` interior vertex shift (`1.22 px` vertex-to-vertex, `0.22 px` perpendicular to polyline):** On `seg[3][1]`, OpenCV `distanceTransform(DIST_L2, 5)` (`~1e-5` difference between Python OpenCV 5.0.0 and `@techstark/opencv-js` 4.12.0) + `float64` vs `float32` smoothing shifted the chosen Douglas-Peucker interior vertex by one pixel along the same line (`[28, 100.29]` vs `[29, 99.60]`). Endpoints match within `0.00 px`, and the vertex lies within `0.22 px` of Python's polyline.
2. **Stage 1 regression test `ring_like`:** `tests/golden/ring_like.json` was generated in Stage 1 with `SPINE_MAX_BRANCHES = 0`, whereas `js/config/spine_settings.js` defaults `SPINE_MAX_BRANCHES = 3`. With W5 now active, `tests/v50_stage1.test.js` line 121 was updated to pass `{ SPINE_MAX_BRANCHES: 0 }` so Stage 1 tests validate against the `SPINE_MAX_BRANCHES = 0` golden files they were generated from.
3. **OpenCV `INTER_AREA` / `GaussianBlur` in `w5_large_fs_gt1*` and `w7a_smooth_*`:** Both `w5_large_fs_gt1` and `w5_large_fs_gt1_exit` passed within `1.0 px` using OpenCV.js `cv.INTER_AREA`, and W7a `fissureFootprint` / `smoothClassBorders` passed with Jaccard ≥ 0.999.

---

## 5. Assumptions

1. **Separate Stage 2 golden directory (`tests/golden_stage2/`):** `tests/v50_stage1.test.js` reads every `*.json` file in `tests/golden/`, so Stage 2 golden files were placed in `tests/golden_stage2/` to keep Stage 1 golden files untouched.
2. **`extractPatchSpine` parameter order:** Extended as `(cv, compCrop, w, h, minLenPx, frameInfo = null, pxcm = 0, settings = null)` so existing 6-argument callers remain backwards-compatible while Stage 2/integration callers pass `pxcm` and optional `settings`.
3. **`area_rules.js` OpenCV dependency:** `reclassifySideIslands`, `fissureFootprint`, and `smoothClassBorders` take `cv` as their first argument (matching `spineDt` / `extractPatchSpine`) and operate on flat row-major `Uint8Array` masks with explicit `w, h`.

---

## 6. Commands to Run Tests

```bash
# Regenerate Stage 2 golden reference JSONs from Python v50
python tools/make_golden_stage2.py

# Run v50 Stage 2 golden tests (W4, W5, W6, W7a + timing benchmarks)
node --test tests/v50_stage2.test.js

# Run full repository test suite
npm test
```
