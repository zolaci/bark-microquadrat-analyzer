# Stage 3 Report — v37→v50 Port (W7 + W8 Complete; W9 + W10 Pending)

**Date:** 2026-12-21  
**Reference:** `microquadrat_analyzer_-_ridge_detection_v50.py`  
**Completed:** Stages **W7** (Pipeline Integration) and **W8** (Outputs: Stats Panel, 38-col CSV, `.bark` Session).  
**Not Started:** **W9** (V/X Canvas Overlay & Hover) and **W10** (Batch Analysis) — left cleanly unstarted so the app remains 100% working.

---

## 1. Implemented Functionality

### W7 — Pipeline Integration (`js/pipeline/analysis_v50.js`)
- **`pyRound(x, digits = 0)`**: Python-compatible round-half-to-even helper.
- **`resolveSpineSettings(overrides = null)`**: Resolves all 13 constants from `js/config/spine_settings.js`.
- **`makeFissureRecord(...)`**: Port of `_make_fissure_record` (global spine coords, length in cm, spine-sampled widths via `pyRound` + clipping, rounded metrics).
- **`refreshFissureSpinesAfterIslands(...)`**: Port of `_refresh_fissure_spines_after_islands` (re-computes spines/metrics for fissure patches that gained a side island, renumbers IDs `1..n`, rebuilds `fissureSkeleton`).
- **`runSegmentationAndFissures` / `runPostRidgeStage` / `runFissurePipelineV50`**: Full v50 `_execute_fissure_detection` port with staged injection support (`options.injectRidgeSide`), tone-specific segmentation (`includeIntermediateMasks: false`), `reclassifySideIslands`, ridge `fissureFootprint` subtraction, `patchVxItems`, `vxRecords` numbering (`Fissure V #1`, `Ridge X #1`, ...), and `smoothClassBorders`.
- **`USE_V50_PIPELINE = true`** flag in `js/config/spine_settings.js`; `src/algorithms/fissurePipeline.js` dispatches to `runFissurePipelineV50` when enabled and preserves the v37 pipeline when `false`.

### W8 — Outputs & State Wiring
- **Statistics panel (`src/ui/panels.js`)**: `FISSURES` block displays `vIndexFissure`, `xIndexFissure`, and their `/m²` rates; `RIDGE` block displays `vIndexRidge`, `xIndexRidge`, and their `/m²` rates.
- **CSV (`src/io/csv.js`)**: Updated `CSV_HEADERS` to 38 columns (inserting `V_Index_Fissure, X_Index_Fissure, V_Index_Ridge, X_Index_Ridge` after `X_Index_per_m2`) and `buildCsvRow` to use `pyRound`.
- **`.bark` session (`src/io/session.js`)**: Preserves `"version": "32.0"` and all existing fields; writes `v_index_fissure`, `x_index_fissure`, `v_index_ridge`, `x_index_ridge`, `vx_records`, `analysis_version: "v50-web"`, and `spine_settings` (13 settings); restores older v37/v50 `.bark` files with safe defaults (`0`, `[]`, `null`).
- **State & Resets (`src/state/AppState.js`, `src/main.js`)**: Stores the 6 V/X indices, `vxRecords`, `analysisVersion`, `spineSettings`, and resets them (plus `hoverVx`) on new image, clear canvas, crop, rectification, and session load.

---

## 2. Modified Existing `src/` Files

| File | One-line reason |
|---|---|
| `src/algorithms/fissurePipeline.js` | Dispatch to `runFissurePipelineV50` when `USE_V50_PIPELINE` is true (keeping v37 intact when false). |
| `src/state/AppState.js` | Add `overlays.vxSegments`, `hoverVx`, and v50 `analysis` fields (`vIndexFissure`, `xIndexFissure`, `vIndexRidge`, `xIndexRidge`, `vxRecords`, `analysisVersion`, `spineSettings`). |
| `src/ui/panels.js` | Render fissure V/X + `/m²` in `FISSURES` block and ridge V/X + `/m²` in `RIDGE` block. |
| `src/io/csv.js` | Expand `CSV_HEADERS` to 38 columns and use `pyRound` in `buildCsvRow`. |
| `src/io/session.js` | Save/restore v50 V/X fields, `vx_records`, `analysis_version`, and `spine_settings` in `.bark` sessions. |
| `src/main.js` | Persist v50 analysis fields into `AppState` and reset `hoverVx` on clear/crop/rectify/load. |

*(Python reference files were not modified.)*

---

## 3. Golden & Unit Test Results (`tests/v50_stage3.test.js`)

| Stage | Case | Details | Status |
|---|---|---|---|
| W7 | `case_a_rb_sides_off` | 300×200 Reddish-brown, sides OFF (`V=8, X=0`) | **PASS** |
| W7 | `case_b_rb_sides_on` | 300×200 Reddish-brown, sides ON + injected ridge/side (`V=5, X=0`) | **PASS** |
| W7 | `case_c_rb_sides_on_smooth0` | 300×200 Reddish-brown, sides ON, `BORDER_SMOOTHING_CM=0` (`V=5, X=0`) | **PASS** |
| W7 | `case_d_rb_sides_off_exit0` | 300×200 Reddish-brown, sides OFF, `SPINE_FRAME_EXIT_MIN_CM=0` (`V=4, X=0`) | **PASS** |
| W7 | `v37 fallback works when useV50=false` | Verifies legacy v37 path still runs | **PASS** |
| W8 | `CSV_HEADERS` 38-col & `python_v50_sample.csv` | Exact 38-column header + row match | **PASS** |
| W8 | `loads python_v50_sample.bark` | Restores all 6 V/X indices and `vx_records` | **PASS** |
| W8 | `loads v37-style .bark` | Missing v50 fields default safely (`0`, `[]`, `null`) | **PASS** |
| W8 | `buildSessionJson` | Includes `version: "32.0"`, `analysis_version`, 13 `spine_settings`, `vx_records` | **PASS** |

- **Full Repository Suite (`npm test`):** `125 / 125` tests passed across `27` suites (Stage 1, Stage 2, Stage 3, Phase 2–6).

---

## 4. Timing Benchmark

- **Synthetic 300×200 bark image (`case_a_rb_sides_off`, Reddish-brown, sides OFF):** `1103.31 ms` (first cold run) / `~540–620 ms` warm; `case_b_rb_sides_on` (post-ridge + smoothing): `290.27 ms`.
- **Real bark photograph:** Not available in workspace.

---

## 5. Deviations & Assumptions

1. **Test updates for v50 behaviour:** `tests/algorithms.test.js` line 248 was updated to expect `reddishBrown === null` and `light === null` when `analysisVersion === 'v50-web'` (since v50 only computes masks needed by the selected tone), and `tests/io_and_formats.test.js` was updated from 34 to 38 CSV columns.
2. **PNG decoding in Node tests:** `tests/v50_stage3.test.js` uses a lightweight PNG IHDR dimension decoder for `loadBarkSession` in Node (since `Image` / `cv.imdecode` are browser-only); browser `.bark` loading uses the existing `_decodePngInBrowser` path unchanged.
3. **Synthetic bark image:** `tools/make_golden_pipeline.py` uses a 300×200 synthetic bark image (`pxcm = 30`) with neutral brown background `(90, 100, 102)` so only the reddish-brown fissures trigger the Reddish-brown colour-ratio mask.

---

## 6. Commands to Run Tests

```bash
# Regenerate W7/W8 Python golden data, sample .bark, and sample .csv
python tools/make_golden_pipeline.py

# Run Stage 3 (W7 + W8) tests
node --test tests/v50_stage3.test.js

# Run full repository test suite
npm test
```

---

## 7. Manual Check List (Browser Verification)

1. Start the dev server (`npm run dev`), open the app, load a bark image, calibrate scale (or use **Load pre-rectified…**), select a fissure tone, and click **Run analysis**.
2. **Statistics panel (W8):** Verify `FISSURES` shows both `V-index` and `X-index` (plus `/m²`), and `RIDGE` shows both `V-index` and `X-index` (plus `/m²`).
3. **CSV export (W8):** Click **Export CSV…** and verify the downloaded CSV has 38 columns including `V_Index_Fissure, X_Index_Fissure, V_Index_Ridge, X_Index_Ridge`.
4. **`.bark` save/load (W8):** Save a `.bark` session, clear/reload the page, open the `.bark` file, and verify all 6 V/X indices and stats match; also test opening an older v37 `.bark` file.
5. **Clear / Crop / New image (W8):** Click **Clear overlays & masks** and verify all V/X counts reset to `0`.
6. *(Note: W9 V/X canvas overlay & hover and W10 batch analysis are not yet implemented.)*
