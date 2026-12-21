# Stage 3 Plan — v50 Pipeline, Outputs & V/X Overlay (W7 + W8 + W9)

**Reference:** `microquadrat_analyzer_-_ridge_detection_v50.py`  
**Goal:** Connect the tested Stage 1–2 building blocks (`js/`) to the web app (`src/`) behind `USE_V50_PIPELINE = true` while keeping the v37 pipeline intact when the flag is `false`.

## New Files
- `js/pipeline/analysis_v50.js`: Full v50 `_execute_fissure_detection` port (`runFissurePipelineV50`), staged/injectable helpers (`runSegmentationAndFissures`, `runPostRidgeStage`), `pyRound(x, digits = 0)`, `_make_fissure_record`, `_refresh_fissure_spines_after_islands`, ridge footprint subtraction, and `vx_records` numbering/totals.
- `js/overlay/vx_overlay.js`: Pure testable helpers for W9 (`findHoveredVx`, `buildVxDrawCommands`) used by `CanvasView.js`.
- `tools/make_golden_pipeline.py` + `tests/golden_pipeline/*.json`: Headless Python v50 harness & synthetic golden cases (A–D).
- `tests/v50_stage3.test.js`: Golden & unit tests for W7, W8, and W9.

## Planned Edits to Existing `src/` Files
1. `src/algorithms/fissurePipeline.js`: Import `USE_V50_PIPELINE` (from `js/config/spine_settings.js`); export/dispatch to `runFissurePipelineV50` when `USE_V50_PIPELINE` is `true`, keeping `runFissurePipeline` (v37) intact when `false`.
2. `src/workers/analysis.worker.js`: Include `vxRecords`, `vIndexFissure`, `xIndexFissure`, `vIndexRidge`, `xIndexRidge` in worker result transferables/payload.
3. `src/state/AppState.js`: Add `overlays.vxSegments: false`, `hoverVx: null`, and `analysis.{vIndexFissure, xIndexFissure, vIndexRidge, xIndexRidge, vxRecords}`.
4. `src/ui/panels.js` & `index.html`:
   - W8: Update `_formatStatsText` so `FISSURES` shows fissure V/X + /m² and `RIDGE` shows ridge V/X + /m².
   - W9: Add `V / X spine segments` checkbox (`#check-overlay-vx`, yellow `#ffea00` label) after `Ridge spines`.
5. `src/io/csv.js`: Update `CSV_HEADERS` to 38 columns (inserting `V_Index_Fissure, X_Index_Fissure, V_Index_Ridge, X_Index_Ridge` after `X_Index_per_m2`) and `buildCsvRow` with `pyRound`.
6. `src/io/session.js`: Add `v_index_fissure`, `x_index_fissure`, `v_index_ridge`, `x_index_ridge`, `vx_records`, `analysis_version: 'v50-web'`, `spine_settings` to `buildSessionJson`; restore with safe defaults in `loadBarkSession` & `buildSummaryFromRestored`.
7. `src/image/CanvasView.js`: Render `vx_records` via `buildVxDrawCommands` (checkbox + hover), handle pointer hover (`20 px` screen threshold, disabled in `DRAW_POLYLINE`, `CROP_DRAG`, `EDIT_POINTS`, `ADD_POINT`), redraw only when `hoverVx` changes.
8. `src/main.js`: Store the new v50 fields in `state.analysis` after worker completion and reset `hoverVx` / v50 fields on new image, clear canvas, crop, rectification, and session load.
9. `src/i18n/en.js` & `src/i18n/hu.js`: Add EN/HU keys for `overlay.vxSegments` and any new stats/UI strings.
