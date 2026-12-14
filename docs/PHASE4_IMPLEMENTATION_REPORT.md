# Phase 4 — Geometric Preprocessing Implementation Report

**Project:** Bark Microquadrat Quantitative Analyzer v37.0 (Ridge & Side Edition) — Browser Edition  
**Date:** 2026-12-14  
**Authoritative Reference:** `microquadrat_analyzer - ridge detection_v37.py`  
**Scope:** Perspective rectification & ruler-based calibration, interactive & margin-based cropping (with single-level undo), and Box Zoom.

---

## 1. Implemented Functionality

All Phase 4 geometric preprocessing capabilities were implemented without altering validated Phase 2 or Phase 3 scientific algorithms:

1. **Perspective Rectification & Ruler-Based Calibration:**
   - Two-ruler interactive polyline drawing (`DRAW_POLYLINE` mode) with live rubber-band segment preview and clamped image coordinates (`canvasToImageClamped`, matching Python `c2i`).
   - Web Worker OpenCV.js grayscale bilinear profile sampling (`detectTicksAlongPolyline`), profile inversion (`255 - profile`), `[0.25, 0.5, 0.25]` `mode='same'` smoothing, sensitivity-based thresholding (range `1–100`, default `70`), `minDistPx = max(2, trunc(N / 450))` spacing, and local peak selection.
   - Manual tick mark editing (`EDIT_POINTS` mode): orthogonal projection hover preview (`dist * scale < 35` px) with dashed perpendicular tick indicator, left-click insertion with arc-length sorting (`sortPointsAlongPolyline`), and right-click deletion (`dist * scale < 25` px).
   - Two-point ruler scale calibration (`CALIB_P1`, `CALIB_P2`, `getNearestPointIndex` within `30` canvas px, `askCalibrationDistanceCm` modal with `numIntervals` default and `min = 0.1` cm, linear `cmCoords` assignment).
   - Dynamic rectification UI state machine (`_syncRectificationUI`) and status/point-list readouts (`#rect-cal-status`, `#rect-pt-list`).
   - Two-ruler bilinear coordinate map generation (`computeRectificationGeometry`) and `cv.remap(..., cv.INTER_CUBIC)` execution inside `analysis.worker.js`, replacing the working `HTMLImageElement` + `ImageData`, updating dimensions and `pxPerCm`, and clearing stale analysis state while preserving sample metadata, tone selection, and analysis parameters.

2. **Interactive & Margin-Based Image Cropping + Single-Level Undo:**
   - Interactive rectangle crop (`CROP_START` / `CROP_DRAG`) with dashed red `#ff1744` canvas preview, `>= 10 × 10` px validation (`computeInteractiveCropRect`), original image coordinate slicing (`cropRgbaBuffer`), working image replacement, analysis reset (`getInitialAnalysisState`), view reset, and preservation of `pxPerCm` and `metadata`.
   - Margin-based crop (`computeMarginCropRows`) converting top and bottom millimetre margins to integer pixel rows (`round((mm / 10) * pxPerCm)`), validating calibration presence and `topPx + botPx < height - 10`.
   - Single-level crop undo (`crop.undoImageData`) restoring pre-crop image dimensions and clearing analysis overlays/results.

3. **Box Zoom:**
   - Interactive Box Zoom toggle (`#btn-zoom-box` in `#canvas-toolbar` and `#btn-zoom-box-panel` in `View & Overlays`) and `Escape` cancellation.
   - Dashed cyan `#00e5ff` drag rectangle in canvas space fitting selected image bounds (`bw > 15 && bh > 15`) to `95%` of the viewport (`computeBoxZoomView`) without modifying image data or invalidating analysis results.

4. **Localization (EN / HU):**
   - Complete English and Hungarian translations (`249` keys in `src/i18n/en.js` and `249` keys in `src/i18n/hu.js`, verified `0` missing/extra keys across `index.html` and `src/**/*.js`).

---

## 2. Files Created and Modified

### Created
- [src/algorithms/rectification.js](file:///d:/Kutat%C3%A1s/ELTE/k%C3%A9rgek/kvantitativ/szoftver/src/algorithms/rectification.js) — Pure tick detection, polyline point sorting, nearest-point lookup, calibration `cmCoords` computation, 1D piecewise-linear interpolation, rectification geometry map generation, and OpenCV.js `cv.remap` execution (`try/finally` Mat cleanup).
- [src/image/cropUtils.js](file:///d:/Kutat%C3%A1s/ELTE/k%C3%A9rgek/kvantitativ/szoftver/src/image/cropUtils.js) — Pure interactive crop bounds, margin crop row calculations, RGBA buffer slicing, and Box Zoom viewport calculation.
- [tests/phase4.test.js](file:///d:/Kutat%C3%A1s/ELTE/k%C3%A9rgek/kvantitativ/szoftver/tests/phase4.test.js) — Automated unit and workflow integration tests (11 new tests).
- [docs/PHASE4_IMPLEMENTATION_REPORT.md](file:///d:/Kutat%C3%A1s/ELTE/k%C3%A9rgek/kvantitativ/szoftver/docs/PHASE4_IMPLEMENTATION_REPORT.md) — This report.

### Modified
- [src/image/imageUtils.js](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/image/imageUtils.js) — Added `imageDataToHtmlImage` helper for PNG blob conversion of transformed working images.
- [src/workers/analysis.worker.js](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/workers/analysis.worker.js) — Added `'detect-ticks'` and `'rectify-image'` worker handlers with zero-copy `ArrayBuffer` transfer.
- [src/workers/workerClient.js](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/workers/workerClient.js) — Added `detectTicksInWorker` and `rectifyImageInWorker`.
- [src/algorithms/index.js](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/algorithms/index.js) — Exported Phase 4 rectification and worker client functions.
- [src/state/AppState.js](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/state/AppState.js) — Added `view.zoomBoxActive`, `rectification`, and `crop` state slices and deep-merge support.
- [src/image/CanvasView.js](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/image/CanvasView.js) — Added `canvasToImageClamped`, `clearTransientPreviews`, `getPreviewTickPoint`, left-drag Box Zoom and crop rectangle handling (with `window` drag listeners), polyline/tick rendering (`_drawLineData`), rubber-band preview, and `EDIT_POINTS` perpendicular tick preview.
- [index.html](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/index.html) — Replaced Rectification and Cropping placeholders with full controls; added `#btn-zoom-box` and `#btn-zoom-box-panel`.
- [src/styles/panels.css](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/styles/panels.css) and [src/styles/canvas.css](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/styles/canvas.css) — Added styles for margin grid, numeric inputs, rectification status box, button variants, and active toolbar button state.
- [src/ui/panels.js](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/ui/panels.js) — Wired workflow step navigation, rectification/crop/Box Zoom event bindings, `_syncRectificationUI`, and `_syncCroppingAndZoomUI`.
- [src/ui/modals.js](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/ui/modals.js) — Added `askCalibrationDistanceCm`.
- [src/ui/topbar.js](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/ui/topbar.js) — Enabled/disabled `#btn-zoom-box` alongside existing zoom toolbar controls.
- [src/i18n/en.js](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/i18n/en.js) and [src/i18n/hu.js](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/i18n/hu.js) — Added English and Hungarian Phase 4 strings.
- [src/main.js](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/main.js) — Orchestrated polyline drawing, worker tick detection, manual tick editing, calibration, rectification, interactive/margin cropping, undo crop, Box Zoom, `Escape` mode cancellation, and working-image replacement (`_applyTransformedWorkingImage`).

---

## 3. Algorithms and Geometric Procedures Ported

| Procedure | Python v37 Source | Browser Port | Key Mathematical Details |
|---|---|---|---|
| Polyline sampling | `detect_ticks_along_polyline` (L1656–1665) | `samplePolylinePoints` | `numSamples = max(2, ceil(dist))`; `endpoint = (i === nSeg - 1)`; float32 coordinates. |
| Profile smoothing & peaks | `detect_ticks_along_polyline` (L1666–1686) | `detectTicksAlongPolyline`, `convolveSame3`, `findTickPeaks` | `BGR2GRAY` + bilinear `cv.remap`; `255 - profile`; `[0.25, 0.5, 0.25]` zero-padded `same` convolution; `threshold = pMin + max(1, pMax - pMin) * ((100 - sens) / 100) * 0.85`; `minDistPx = max(2, trunc(N / 450))`. |
| Tick ordering | `sort_points_along_polyline` (L1696–1712) | `sortPointsAlongPolyline` | Arc-length projection `cumLen + u * L` onto nearest polyline segment. |
| 2-point calibration | `get_nearest_point_index`, `execute_calibration` (L1723–1757) | `getNearestPointIndex`, `computeCalibratedCmCoords` | `dist * scale < 30` hit test; `stepCm = distCm / abs(idx2 - idx1)`; `cmCoords[i] = float32(i * stepCm)`. |
| Perspective rectification | `rectify` (L1784–1846) | `computeRectificationGeometry`, `rectifyImage` | `targetPxCm = (pxPerCmA + pxPerCmB) / 2`; `outW = round((maxCm - minCm) * targetPxCm)`; `outH = round(mean(norm(B0-A0), norm(Bn-An)))`; `np.interp` along both rulers + vertical linear blend; `cv.remap(..., INTER_CUBIC, BORDER_CONSTANT, (0,0,0))` on BGR before RGBA conversion. |
| Interactive crop | `execute_interactive_crop` (L1855–1878) | `computeInteractiveCropRect`, `cropRgbaBuffer` | Clamped `c2i` coords truncated via `trunc()`, `width >= 10 && height >= 10`. |
| Margin crop | `crop_margins` (L1880–1913) | `computeMarginCropRows`, `cropRgbaBuffer` | `round((mm / 10) * pxPerCm)`; rejects `topPx + botPx >= height - 10`. |
| Box Zoom | `on_left_release` (L1430–1452) | `computeBoxZoomView` | Active when `bw > 15 && bh > 15`; `newScale = clip(min(cw/wSel, ch/hSel) * 0.95, 0.01, 50.0)`; centered on `(ixMid, iyMid)`. |

---

## 4. Automated Test Results

Executed `npm test` (`node --test tests/*.test.js`) after final edits:
- **Total suites:** 4
- **Total tests:** 26 (`15` existing Phase 2/3 tests + `11` new Phase 4 unit & workflow integration tests)
- **Passed:** 26 / 26 (`0` failed, `0` skipped)
- **Production build:** `npm run build` (`vite build`) succeeded (`dist/index.html`, `dist/assets/analysis.worker-DXa-EvHU.js`, `dist/assets/main-BG1f6H7R.css`, `dist/assets/main-B6epeT-Z.js`).
- **i18n audit:** `249` EN keys == `249` HU keys; all `223` statically referenced keys in `index.html` and `src/**/*.js` present in both locales.
- **OpenCV.js Mat cleanup:** All `cv.Mat` instances in `detectTicksAlongPolyline` and `rectifyImage` are explicitly `.delete()`d inside `try/finally` blocks; `cv.Scalar` is a plain JS array in `@techstark/opencv-js` with no C++ destructor.

---

## 5. Python v37 vs. Browser Validation Results

Cross-validated directly against Python `5.0.0` (`cv2`) + NumPy `2.5.3` on a synthetic skewed `800 × 600` bark microquadrat image featuring a bent 2-segment TOP ruler (`11` ticks), a tilted BOTTOM ruler (`11` ticks), and dark bark fissures:

| Check | Python v37 | Browser JS / OpenCV.js | Delta / Similarity |
|---|---|---|---|
| Tick detection (TOP, sens=70) | 11 ticks | 11 ticks | `0.0` px max coordinate diff |
| Tick detection (TOP, sens=40) | 11 ticks | 11 ticks | `0.0` px max coordinate diff |
| Tick detection (TOP, sens=90) | 11 ticks | 11 ticks | `0.0` px max coordinate diff |
| Tick detection (BOTTOM, sens=70) | 11 ticks | 11 ticks | `0.0` px max coordinate diff |
| Manual tick insertion + sort | 12 ticks | 12 ticks | `0.0` px max coordinate diff |
| Calibration (`cm_coords`) | 11 values each | 11 values each | `0.0` max diff |
| Rectified dimensions (`outW × outH`) | `669 × 399` | `669 × 399` | Exact match |
| Rectified scale (`target_pxcm`) | `66.91980743` | `66.91980150` | `5.94e-6` px/cm (`0.000009%`) |
| Remap coordinate grids (`map_x`, `map_y`) | `float32` | `Float32Array` | Max abs diff `6.1e-5` px (`X`), `3.05e-5` px (`Y`) |
| Rectified RGBA pixels (`INTER_CUBIC`) | `cv2.remap` (BGR→RGBA) | `cv.remap` (BGR→RGBA) | `93.47%` byte-exact, `MAE = 0.0666 / 255`, `maxDiff = 4` |
| Interactive crop (`[45.7,30.2]→[610.9,410.4]`) | `565 × 369` | `565 × 369` | Exact dims; `MAE = 0.0657`, `maxDiff = 3` (inherited from remap) |
| Margin crop (`5.5 mm` top, `7.2 mm` bot) | `37` / `48` rows (`565 × 284`) | `37` / `48` rows (`565 × 284`) | Exact rows & dims; `MAE = 0.0645`, `maxDiff = 3` |
| Box Zoom (`[120,80]→[420,280]` on `1000×700`) | `scale`, `pan_x`, `pan_y` | `scale`, `panX`, `panY` | `0.0` diff on `scale`, `panX`, `panY` |

---

## 6. Known Discrepancies & Preserved Python Issues

1. **Sub-pixel `INTER_CUBIC` rounding differences (`MAE = 0.067`):** Python's `dist_pxA` sums `float32` `np.hypot` differences whereas JS accumulates in IEEE-754 `float64`, shifting `target_pxcm` by `~5.9e-6` and `map_x`/`map_y` by `<= 6.1e-5` px. Together with OpenCV 5.0 (desktop Python) vs OpenCV 4.12 WASM (browser) `INTER_CUBIC` fixed-point interpolation tables, ~6.5% of pixels near high-contrast edges differ by `1–4` intensity levels out of `255`.
2. **Stale analysis reset on `rectify()` (intentional safety fix):** Python v37 `rectify()` does not call `clear_canvas()` because Python has no standalone "Set image width" button and locks rectification whenever `current_pxcm` is set. In the browser edition, because `Set image width (cm)…` allows running Phase 2/3 before rectification, `rectify()` explicitly clears stale masks/metrics/depth records via `getInitialAnalysisState()` while preserving `metadata`, `fissureTone`, and `params`. Additionally, `rectification.locked` is set only on `Load pre-rectified…` and `rectify()` completion (not by `Set image width (cm)…`).
3. **Negative margin guard in `crop_margins`:** Python v37 lacks a `< 0` check on `top_val_mm`/`bot_val_mm` (causing negative Python slice indexing). `computeMarginCropRows` explicitly rejects negative margins with an error message rather than slicing invalid array offsets.
4. **Canvas `resetView()` margin factor:** Preserved existing Phase 1 `CanvasView.resetView()` factor of `0.90` (Python v37 uses `0.85`). Box Zoom matches Python's `0.95` factor exactly.
5. **Preserved Python polyline/calibration conventions:** Rulers assume consistent start-to-end orientation (`cmCoords[0] = 0`) and `sensitivity` changes apply on polyline finalization rather than retroactively modifying `currentLine`.

---

## 7. Remaining Limitations & Verification Status

- **Live Browser End-to-End Session Interrupted:** A browser verification subagent was started against `npx vite preview --port 4173 --strictPort`, and was stopped via user browser takeover (`http://localhost:4173`) prior to completing interactive calibration, rectification, cropping, Box Zoom, and Hungarian UI clicks in the live DOM. Consequently, live UI interaction beyond automated unit/worker/Python checks should be manually verified in the running browser preview before final sign-off.
- **Excluded Future Phases (Not Implemented):** `.bark` ZIP session save/load, CSV export/merge, Help/About dialogs, and TIFF/BMP decoding remain outside Phase 4 scope.
