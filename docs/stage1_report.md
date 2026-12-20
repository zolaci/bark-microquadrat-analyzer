# Stage 1 Report — v37→v50 Port (W1 + W2 + W3)

**Date:** 2026-12-20  
**Reference:** `microquadrat_analyzer_-_ridge_detection_v50.py`  
**Plan:** `docs/Web Port Plan v37 to v50 Changes.pdf` (§3, §4, §14, §15, §16)  
**Scope:** Strictly Stages **W1** (Shared Tools), **W2** (Frame Rules), and **W3** (Spine Extraction without W4 exits or W5 side branches).

---

## 1. Implemented Modules

- **`js/config/spine_settings.js`**: All 13 v50 configuration constants with exact Python names and defaults (`SPINE_MAX_BRANCHES = 3`, `SPINE_BRANCH_ELONGATION = 2.0`, `SPINE_BRANCH_SEARCH_PIXELS = 10000`, `SPINE_CENTER_POWER = 2.0`, `SPINE_FRAME_TOL_PX = 4`, `SPINE_FRAME_HUG_RATIO = 2.5`, `SPINE_FRAME_EXIT_MIN_CM = 0.3`, `SPINE_MAX_FRAME_ARMS = 12`, `SPINE_X_TOLERANCE_CM = 0.5`, `SPINE_V_EXCLUDES_X = true`, `SPINE_JUNCTION_MERGE_CM = 0.1`, `SPINE_VX_SHOW_RADIUS_CM = 0.5`, `BORDER_SMOOTHING_CM = 0.15`).
- **W1 — `js/algorithms/spine_core.js`**:
  - `TypedMinHeap` on `Float64Array` / `Int32Array` ordering by `(distance, paddedIndex)` with dynamic capacity growth.
  - `spineDijkstra`: 1-px bordered flat grid (`W2 = w + 2`), fixed 8-neighbor order, `1.41421356 * 0.5` / `1.0 * 0.5` edge cost, stale-entry skip, early stop at `target`, optional `needParent = false`.
  - `spineSweep`: uniform step sweep (`1.41421356` / `1.0`).
  - `spineTrace`: parent walk returning `[x, y]` from source to end.
  - `spineFarthest`: replaces non-finite distances with `-1.0`, selects first (lowest index) maximum.
  - `spineDt`: edge-replicated padding on open frame sides (`P = min(max(h, w), 256)`) + 1-px zero border + OpenCV.js `cv.distanceTransform(..., cv.DIST_L2, 5)`.
- **W2 — `js/algorithms/frame_runs.js`**:
  - `spineFrameRuns`: single coordinate-mapping helper per side (`L`, `R`, `T`, `B`) returning `{ side, a, b, center, pixels, hug }` identically to Python's flipped/transposed views.
  - `spineSnapToFrame`: tip snapping within `tol` and corner longest-run tie-break.
- **W3 — `js/algorithms/spine_extraction.js`**:
  - `isLineInMask` & `extractPatchSpine`: early pixel-count rejection (`max(12, min_len_px)`), 2×2 PCA angle & aspect ratio, frame flags & hug filtering, `spineDt` + centre cost, two-sweep tip finding & `geo_len` check, tip frame snapping with collapse safety check, main centred `spineDijkstra` path, 3-pass `±3` mask-constrained smoothing, `cv.approxPolyDP` Douglas-Peucker simplification (`epsilon = clamp(len * 0.015, 1.0, 3.0)`), and `max(3.0, min_len_px / 5.0)` length filter.
  - Marked `// TODO W4: frame exits (block 3b)` and `// TODO W5: side branches (block 4)`.

---

## 2. Golden Reference Test Results (`tests/v50_stage1.test.js`)

Generated from Python v50 (`SPINE_MAX_BRANCHES = 0`) via `tools/make_golden.py` into `tests/golden/*.json`.

| Case | Dimensions | W1 (Sweep/DT/Dijkstra/Trace) | W2 (Runs & Snap) | W3 (Spines/Angle/Aspect) | Status |
|---|---|---|---|---|---|
| `straight_bar` | 80×40 | PASS | PASS | PASS | **PASS** |
| `curved_bar` | 80×60 | PASS | PASS | PASS | **PASS** |
| `wide_blob` | 80×60 | PASS | PASS | PASS | **PASS** |
| `thick_v_shape` | 70×70 | PASS | PASS | PASS | **PASS** |
| `ring_like` | 70×70 | PASS | PASS | PASS | **PASS** |
| `thin_with_gap` | 80×50 | PASS | PASS | PASS | **PASS** |
| `touch_left_frame` | 70×40 | PASS | PASS | PASS | **PASS** |
| `leave_top_frame` | 40×60 | PASS | PASS | PASS | **PASS** |
| `hug_bottom_frame` | 80×30 | PASS | PASS | PASS | **PASS** |
| `corner_two_sides` | 50×50 | PASS | PASS | PASS | **PASS** |
| `touch_three_sides` | 200×50 | PASS | PASS | PASS | **PASS** |
| `random_noisy_blob` | 80×60 | PASS | PASS | PASS | **PASS** |

- **Total:** `37 / 37` subtests passed in `tests/v50_stage1.test.js` (`69 / 69` total across the full repo test suite).

---

## 3. Timing Benchmark

- **600 × 300 curved patch (W1 centred path only: `spineDt` + `centreCost` + 2× `spineSweep` + `spineDijkstra` + `spineTrace`):** **17.41 ms** (586 path points).

---

## 4. Deviations from Python & Reasons

1. **OpenCV `distanceTransform(DIST_L2, 5)` minor float difference (`~1e-5`):** Python runs OpenCV `5.0.0`, while Node/browser runs `@techstark/opencv-js` (`4.12.0`). `spineDt` matches Python well within the `1e-4` tolerance on all cases. In `tests/v50_stage1.test.js`, `spineDijkstra` is tested using Python's `dt` to verify `1e-9` exactness independently of OpenCV version differences.
2. **Smoothing arithmetic (`float64` vs `float32`):** JavaScript arrays use IEEE-754 `float64` while Python smoothing uses `np.float32`; resulting vertex positions still match within `1 px` on all 12 golden cases.

---

## 5. Assumptions

1. **Directory layout (`js/` vs `src/`):** The existing v37 web app lives under `src/` (`src/algorithms/spineExtraction.js`). Per Rule 2 ("Do not modify any existing web file... All new code goes into new files") and the Stage 1 file paths, the new v50 Stage 1 modules were placed in `js/config/spine_settings.js`, `js/algorithms/spine_core.js`, `js/algorithms/frame_runs.js`, and `js/algorithms/spine_extraction.js` so the existing v37 app remains 100% intact until W7 integration.
2. **AST extraction in `tools/make_golden.py`:** Used Python's `ast` module to extract the reference functions without importing `tkinter` or launching a GUI.

---

## 6. Commands to Run Tests

```bash
# Regenerate golden reference JSONs from Python v50
python tools/make_golden.py

# Run v50 Stage 1 golden tests + 600x300 timing benchmark
node --test tests/v50_stage1.test.js

# Run full repository test suite (all existing + v50 Stage 1 tests)
npm test
```
