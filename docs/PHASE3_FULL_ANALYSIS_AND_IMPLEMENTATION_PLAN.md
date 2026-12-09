# Phase 3 — Full Source Code Analysis and Implementation Plan

**Project:** Bark Microquadrat Quantitative Analyzer v37.0 (Ridge & Side Edition) — Browser Edition  
**Date:** 2026-12-09  
**Authoritative Scientific Reference:** `microquadrat_analyzer - ridge detection_v37.py` (3,721 lines, unmodified)  
**Scope:** Complete analysis and implementation plan for all remaining Python v37 functionality beyond the validated Phase 2 fissure pipeline.

> **Note:** This document is an analysis and planning deliverable only. No source files, configurations, existing reports, or Phase 2 scientific algorithms were modified.

---

## 1. Complete Inventory of Remaining Python v37 Functionality

Every capability in `microquadrat_analyzer - ridge detection_v37.py` outside the already-implemented Phase 2 fissure segmentation/spine/V-index pipeline (`lines 2128–3086`) is catalogued below.

### 1.1 Ridge & Side Segmentation and Ridge Spine / X-Index Processing
| Python Symbol / Section | Lines | Functionality |
|---|---|---|
| `_execute_fissure_detection` — Stage J (`analyze_sides_var == False` branch) | 3089–3093 | When side analysis is OFF: `ridge_mask = bitwise_not(fissure_mask)`, `side_mask = zeros`. |
| `_execute_fissure_detection` — Stage J (`analyze_sides_var == True` branch) & `_norm01` | 3094–3231 | 6-score ensemble (`score1..score6`, `1.5x` weight on EDT `score4`), K=2 K-means thresholding on `inter_fissure_mask`, tone constraint flip (`ridge_l_mean < side_l_mean`), `_smooth_and_deisland_mask` with `bounding_mask=inter_fissure_mask`, coarse morphological close/open (`_coarse_r`), min blob area filtering (`_min_ridge_blob`, `_min_side_blob`), full-coverage Voronoi/EDT assignment for uncovered pixels, and side-between-fissure-and-ridge boundary enforcement via 3×3 fissure dilation. |
| `_execute_fissure_detection` — Ridge midline extraction & `X-index` (Stage K) | 3232–3270 | Connected-component scan (`connectivity=8`, `area >= min_area_px`) on `ridge_mask`, per-component `_extract_patch_spine(comp_crop, min_len_px)`, rasterisation of `ridge_skeleton` (`thickness = max(2, round(pxcm * 0.07))`) and `ridge_skel_map` (`uint16` pass counter), and `X-index` counting connected components (`connectivity=8`, `area >= 5`) where `ridge_skel_map > 1`. |

### 1.2 Interactive Fissure Depth & 3D Side Geometry
| Python Symbol / Section | Lines | Functionality |
|---|---|---|
| `enable_add_depth_mode` | 1931–1936 | Activates `ADD_DEPTH` interaction mode (requires `fissure_metrics`). |
| `handle_add_depth_click` | 1938–1991 | Finds closest fissure spine segment via `_project_point_on_polyline`, checks canvas proximity (`dist * scale <= 35` px), prompts for depth in mm (`0.1..500.0`), extracts `<= 2 cm` sub-segment centered at click (`_extract_subsegment`, `half_len_px = 1.0 * pxcm`), records `{id, fid, seg_idx, depth_mm, depth_cm, click_pt, sub_seg, length_cm}`, updates `fissure_depths`, triggers 3D & ecological index recalculation. |
| `_project_point_on_polyline` | 575–599 | Projects a 2D point onto a polyline, returning `(proj_pt, dist, normal_vector)`. |
| `_extract_subsegment` | 602–662 | Extracts exact arc-length sub-polyline `[s_best - half_len_px, s_best + half_len_px]` with interpolated endpoints. |
| `on_right_click` (depth context menu) & `_cancel_fissure_depth` | 1567–1605 | Hit-tests `fissure_depth_records` (`dist * scale <= 25` px), pops context menu to delete a record, updates `fissure_depths`, recalculates 3D side geometry and ecological indices. |
| `on_mouse_move` (depth hover tooltip) | 1627–1642 | Hit-tests `fissure_depth_records` (`dist * scale < 20` px) and renders hover tooltip `"Depth: X.X mm (len: Y.Y cm)"` on canvas. |
| `recalculate_3d_side_geometry` | 1993–2038 | Computes `estimated_3d_side_area_cm2` via hypotenuse expansion on measured `<= 2 cm` sub-segments while leaving unmeasured spine lengths at 2D side width. |

### 1.3 Ecological Indices & Full Statistics Formatting
| Python Symbol / Section | Lines | Functionality |
|---|---|---|
| `compute_ecological_indices` | 3299–3337 | Computes `rugosity_index`, `fissure_orientation_vector` (`σ`, circular std in degrees), and `depth_to_width_ratio` (`D/W`), then refreshes stats display. |
| `update_stats_display` | 878–1003 | Full grouped statistics block: `FILE INFO` (including `extra_metadata` & `Inner bark thickness = Bark_thickness_mm - mean_depth_cm * 10`), `IMAGE`, `FISSURES`, `RIDGE` (`Ridge area`, `Ridge coverage`, `X-index`, `X-index/m²`), `SIDE` (`Side area (2D)`, `Side coverage`, `Depths measured`, `Mean depth`), `3D RECONSTRUCTION` (`Est. 3D side area`, `3D/2D ratio`), `ECOLOGICAL INDICES` (`RI`, `σ`, `D/W`). |

### 1.4 Perspective Rectification, Tick Detection & Scale Calibration
| Python Symbol / Section | Lines | Functionality |
|---|---|---|
| `start_polyline`, `on_left_click` (`DRAW_POLYLINE`), `on_right_click` | 1647–1653, 1500–1502, 1538–1551 | Interactive polyline drawing for top ruler (`#1`) then bottom ruler (`#2`), live dashed rubber-band preview (`on_mouse_move` / `draw`). |
| `detect_ticks_along_polyline` | 1655–1686 | Samples grayscale image along polyline via bilinear `cv2.remap`, inverts (`255 - profile`), smooths with `[0.25, 0.5, 0.25]`, thresholds with sensitivity slider (`1..100`, default `70`), enforces `min_dist_px = max(2, int(N / 450))`, returns local peak `[x, y]` points. |
| `toggle_edit_points_mode`, `sort_points_along_polyline`, `on_mouse_move` (`EDIT_POINTS`), `on_left_click`, `on_right_click` | 716–726, 1696–1712, 1612–1625, 1503–1519, 1553–1565 | Orthogonal projection preview onto ruler polyline (`dist * scale < 35` px) with normal tick preview; left-click inserts sorted point; right-click deletes nearest point (`dist * scale < 25` px). |
| `start_calibration`, `get_nearest_point_index`, `execute_calibration` | 1714–1757 | Two-point reference selection (`CALIB_P1`, `CALIB_P2`, `dist * scale < 30` px), prompts for physical distance (`cm`, default `abs(idx2 - idx1)`, min `0.1`), assigns linear `cm_coords` to all tick points on active ruler, pushes to `self.lines`. |
| `clear_current`, `update_calstatus`, `update_rectification_ui_state` | 1759–1782, 664–714 | Ruler workflow state machine (TOP → BOTTOM → READY), active point list summary (`P1:(x,y)...`). |
| `rectify` | 1784–1846 | Builds bilinear `map_x`, `map_y` grid via `np.interp` over overlapping `[min_cm, max_cm]` range of top/bottom rulers, computes `target_pxcm`, `out_w`, `out_h`, warps via `cv2.remap(..., INTER_CUBIC)`, replaces working `img` & `raw_img`, sets `current_pxcm`, clears `lines`. |

### 1.5 Image Cropping (Interactive & Margin-Based) with Undo
| Python Symbol / Section | Lines | Functionality |
|---|---|---|
| `enable_interactive_crop`, `on_left_click`, `on_left_drag`, `on_left_release`, `execute_interactive_crop` | 1848–1878, 1496–1499, 1425–1428, 1453–1454 | Rectangle crop drag with dashed red preview (`draw`), enforces `w >= 10 && h >= 10`, saves `undo_img` / `undo_raw_img`, crops working image, calls `clear_canvas()` and `reset_view()`. |
| `crop_margins` | 1880–1913 | Requires `current_pxcm`; converts top/bottom margins (`mm`, default `0.0`) to pixel rows, validates `top_px + bot_px < h - 10`, saves undo backup, slices rows, clears analysis. |
| `undo_crop` | 1915–1925 | Restores single-level pre-crop `img` and `raw_img`, clears analysis, disables Undo button. |

### 1.6 Canvas Rendering Extensions, Box Zoom, Metadata, Session I/O, CSV I/O & Help
| Python Symbol / Section | Lines | Functionality |
|---|---|---|
| `refresh` & `draw` (additional layers) | 1207–1387 | Translucent blending (`0.65 img + 0.35 overlay`) of `ridge_mask` (`[0,255,0]` green), `side_mask` (`[255,0,255]` magenta), `fissure_mask` (`[0,0,255]` red in RGB); opaque `ridge_skeleton` (`#ff9800` orange); depth sub-segment white+blue polylines + hover tooltip; ruler polylines, numbered tick points, `CALIB_P1/P2` highlights, `EDIT_POINTS` tick preview, `CROP_DRAG` rectangle. |
| `toggle_zoom_mode`, `on_left_drag`, `on_left_release` (box zoom) | 434–450, 1417–1452 | Interactive drag-rectangle box zoom fitting selected region at `95%` viewport scale. |
| `open_metadata_dialog` | 800–866 | Modal form for `ID`, `Species`, `Circumference_cm`, auto-calculated `DBH_cm = circ / π`, `Bark_thickness_mm`, `Orientation` (`North`/`South`), `Comment`. |
| `export_canvas_image` | 452–572 | Exports current viewport-rendered canvas (image + active overlays + depth highlights + rulers + scale frame) as PNG. |
| `export_csv_results` | 3350–3467 | Single-row UTF-8 CSV export with 34 columns matching `CSV_HEADERS`. |
| `merge_csv_files` | 3469–3501 | Multi-file CSV merger preserving header from first file and appending data rows from selected CSVs. |
| `save_bark_session` & `load_bark_session` | 3503–3715 | ZIP archive (`.bark`) containing `image.png`, optional `fissure_mask.png`, `ridge_mask.png`, `side_mask.png`, `skeleton.png`, and `session.json` (version `"32.0"` schema), restoring all state, overlays, and re-rasterising `ridge_skeleton` from `ridge_spine_pts`. |
| `show_user_manual`, `show_about` | 753–795 | Plain-text user manual and about dialog. |
| `load_image` / `open_pre_rectified_image` TIFF/BMP support | 1008–1165 | Desktop supports `.tif`, `.tiff`, `.bmp` in addition to PNG/JPEG. |

---

## 2. Current Browser Implementation Status

Inspected directly across all files in `index.html` and `src/`.

### 2.1 Already Implemented & Functional (Do Not Modify Phase 2 Fissure Core)
- **Application shell & layout** ([index.html](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/index.html), `src/styles/*.css`): Three-column layout (`#left-panel`, `#center-panel`, `#right-panel`), collapsible sections, workflow step nav (`1`–`5`), toast notifications (`src/ui/toast.js`), modal framework (`src/ui/modals.js`).
- **Image loading & canvas viewer** ([ImageLoader.js](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/image/ImageLoader.js), [imageUtils.js](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/image/imageUtils.js), [CanvasView.js](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/image/CanvasView.js)):
  - Local PNG/JPEG decoding, drag-and-drop, pre-rectified width prompt (`askImageWidthCm`), quick width calibration (`#btn-set-scale`), clear image.
  - HiDPI DPR-aware canvas rendering (`_syncCanvasSize`), cursor-anchored wheel zoom, right/middle drag pan, touch pinch/pan, `R`/`+`/`-` keyboard shortcuts, `canvasToImage`/`imageToCanvas`, `drawScaleFrame` (0.5 cm ticks + cm labels), and PNG viewport export (`_exportCanvasAsPng`).
- **OpenCV.js Web Worker & Phase 2 Fissure Pipeline** (`src/workers/`, `src/algorithms/`):
  - `@techstark/opencv-js` (`4.12.0-release.1`) bundled in ES module worker `analysis.worker.js` with `waitForOpenCV`, staged startup diagnostics, `retryAnalysisWorker()`, and explicit `Mat.delete()` cleanup.
  - Phase 2 scientific algorithms (`segmentation.js`, `spineExtraction.js`, `thinning.js`, `fissurePipeline.js`, `cvUtils.js`): Dark/Reddish-brown/Light/Mixed segmentation, mask fusion, distance transform, connected-component filtering, `_extract_patch_spine` port, Zhang–Suen thinning, V-index, final mask smoothing, per-fissure metrics, and fissure summary metrics.
  - Intermediate mask-layer selector (`final`, `fused`, `dark`, `reddishBrown`, `light`) and Patch Inspector (`#patch-inspector`) with yellow canvas bbox + vector spine highlight.
- **i18n infrastructure** (`src/i18n/index.js`, `en.js`, `hu.js`): Live `EN` / `HU` switching with `data-i18n` and `onLanguageChange`.

### 2.2 Partially Implemented / Placeholders Present
- **`AppState.js`** ([src/state/AppState.js](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/state/AppState.js)):
  - Already defines fields `ridgeMask`, `sideMask`, `fissureDepths`, `fissureDepthRecords`, `estimatedSideArea3dCm2`, `xIndex`, `rugosityIndex`, `fissureOrientationVector`, `depthToWidthRatio`, `metadata`, `overlays.ridge`, `overlays.side`, `overlays.ridgeSpines`, and `mode`.
  - **Missing from `AppState`:** `params.analyzeSides` (boolean, default `false`), `analysis.ridgeSkeleton`, `analysis.ridgeSpinePtsList`, `analysis.ratio3dVs2d`, `crop` undo buffer (`undoImageData` / `undoImage`), `rectification` state (`lines`, `currentLine`, `tempPolyline`, `calibRef1Idx`, `calibRef2Idx`, `sensitivity`, `previewTickPt`, `previewTickNormal`), `zoomBoxActive` / `zoomBoxStart` / `zoomBoxEnd`, `hoverDepthId`, `selectedDepthRecordId`.
- **UI placeholders & disconnected controls** ([index.html](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/index.html), [src/ui/panels.js](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/ui/panels.js), [src/main.js](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/main.js)):
  - `#toggle-ridge`, `#toggle-side`, `#toggle-ridge-spines` exist and toggle `AppState.overlays`, **but `CanvasView.render()` ignores them** (only `overlays.fissures` and `overlays.spines` are rendered).
  - `#btn-save-session`, `#btn-load-session`, `#btn-export-csv`, `#btn-export-csv-panel`, `#btn-merge-csv` exist, **but handlers in `main.js` only show warning toasts** (`"not yet implemented"`).
  - `src/io/csv.js` defines `CSV_HEADERS` (34 columns — exact match to Python `headers` lines 3406–3420), `downloadCsv`, and `csvEscape`, **but `exportCsv` throws unimplemented** and there is no `mergeCsvFiles`.
  - `src/io/session.js` is a pure stub (`saveBarkSession` / `loadBarkSession` throw unimplemented; `jszip` is not installed).
  - Left panel Sections `2. Rectification` and `3. Cropping` contain only placeholder `<p>` text; `nav-step` buttons highlight visually via JS calls (`setActiveStep`), without click navigation or mode wiring.

### 2.3 Completely Missing Functionality
1. Ridge/side classification (`analyzeSides`, 6-score ensemble, K=2 K-means, tone constraint, coarse morphology, full-coverage assignment, side-between-fissure-and-ridge enforcement).
2. Ridge spine extraction (`extractPatchSpine` per ridge component), `ridgeSkeleton` rasterisation, and `X-index`.
3. Interactive fissure depth measurement (`ADD_DEPTH` mode, polyline projection, `<= 2 cm` sub-segment extraction, modal dialog, right-click deletion, hover tooltip) and `recalculate_3d_side_geometry()`.
4. Ecological indices (`rugosityIndex`, `fissureOrientationVector`, `depthToWidthRatio`) and full grouped Statistics display (`RIDGE`, `SIDE`, `3D RECONSTRUCTION`, `ECOLOGICAL INDICES`, metadata + `Inner bark thickness`).
5. Additional metadata modal (`ID`, `Species`, `Circumference_cm`, auto `DBH_cm`, `Bark_thickness_mm`, `Orientation`, `Comment`).
6. Interactive & margin-based cropping + 1-level undo crop.
7. Perspective rectification workflow (ruler polyline drawing, `detect_ticks_along_polyline`, `EDIT_POINTS` add/delete with normal preview, 2-point scale calibration, bilinear `cv.remap` rectification).
8. Interactive Box Zoom tool (`Zoom` toggle + drag rectangle).
9. Single-row CSV export & multi-file CSV merger.
10. `.bark` ZIP session save & load (Python v32/v37 compatible).
11. Help / User manual & About dialogs; optional TIFF/BMP decoding (currently marked ❌ in `IMPLEMENTATION_STATUS.md`).

---

## 3. Detailed Processing Workflows

### 3.1 Extended Quantitative Analysis Pipeline (Adding Stages J–L After Phase 2 Stages A–I)

Phase 2 currently runs Stages A–I inside `runFissurePipeline()` (`src/algorithms/fissurePipeline.js`). Phase 3 appends Stages J–L **after** `fissure_mask` (smoothed), `fissure_skeleton`, `fissure_metrics`, `fissure_spine_pts`, and `v_index` are computed, reusing `labMat` (unfiltered `BGR2Lab` from `runToneSegmentation`), `bgrMat`, `pxPerCm`, `minAreaPx`, `minLenPx`, and `smoothRadius`:

1. **Stage J — Ridge & Side Classification** (`lines 3088–3231`):
   - Compute `inter_fissure_mask = bitwise_not(fissure_mask)`.
   - **If `analyzeSides === false`:**
     - `ridge_mask = inter_fissure_mask.clone()`, `side_mask = zeros(H, W)`.
   - **If `analyzeSides === true`:**
     1. Extract `L` channel (`l_chan`, `CV_8UC1`) from unfiltered `labMat`.
     2. Compute 6 normalized feature maps (`_norm01(arr, inter_fissure_mask)` -> `Float32` in `[0, 1]`):
        - `score1`: `_norm01(l_chan)`
        - `score2`: `CLAHE(clipLimit=2.0, tileGridSize=(8,8)).apply(l_chan)` -> `_norm01`
        - `score3`: `cvtColor(bgrMat, COLOR_BGR2GRAY)` -> `bilateralFilter(9, 75, 75)` -> `_norm01`
        - `score4`: `distanceTransform(inter_fissure_mask, DIST_L2, 5)` -> `_norm01`
        - `score5`: `resize(l_chan, (max(4, int(W*0.25)), max(4, int(H*0.25))), INTER_AREA)` -> `resize(..., (W, H), INTER_LINEAR)` -> `_norm01`
        - `score6`: `l_f32 = l_chan / 255.0`, box-blurred (`blur(win, win)` where `win = max(5, int(pxcm * 0.12))`, odd), `local_std = sqrt(max(0, mean_sq - mean_l^2))` -> `1.0 - _norm01(local_std)`
     3. Combine ensemble: `ensemble = (score1 + score2 + score3 + score4 * 1.5 + score5 + score6) / 7.5`.
     4. Extract `valid_ens = ensemble[inter_fissure_mask > 0]`. If `len >= 2`: run `cv.kmeans(valid_ens, K=2, criteria=(EPS+MAX_ITER, 10, 1.0), attempts=10, KMEANS_PP_CENTERS)`; `threshold_val = mean(centers_ens)`; `ridge_cond = (ensemble >= threshold_val) & (inter_fissure_mask > 0)`. Else `ridge_cond = (inter_fissure_mask > 0)`.
     5. Tone constraint (v26): if both ridge and side pixel sets inside `inter_fissure_mask` are non-empty and `mean(L[ridge]) < mean(L[side])`, flip `ridge_cond = !ridge_cond & (inter_fissure_mask > 0)`.
     6. Smooth & de-island: `smooth_ridge = smoothAndDeislandMask(ridge_mask_raw, minAreaPx * 2.0, smoothRadius, boundingMask=inter_fissure_mask)`.
     7. Coarse morphological regularization (v26): ellipse kernel `_coarse_r = max(3, round(pxcm * 0.30))` (odd); `MORPH_CLOSE` then `MORPH_OPEN`, masked by `inter_fissure_mask`. Filter 8-connected components with `area >= max(int(minAreaPx * 3), 50)` -> `ridge_mask`.
     8. Initial side mask: `side_mask = subtract(inter_fissure_mask, ridge_mask)`; filter 8-connected components with `area >= max(int(minAreaPx * 2), 30)`.
     9. Full coverage enforcement (v29): find `_uncovered = inter_fissure_mask & ~(ridge_mask | side_mask)`. If non-zero, compute `distanceTransform(~ridge_mask, DIST_L2, 5)` and `distanceTransform(~side_mask, DIST_L2, 5)`, assign each uncovered pixel to `ridge_mask` if `dist_to_ridge <= dist_to_side`, else `side_mask`.
     10. Side-between-fissure-and-ridge enforcement (v29): dilate `fissure_mask` by `MORPH_ELLIPSE(3, 3)` (1 iteration); for `_contact = dilated_fissure & ridge_mask`, remove `_contact` from `ridge_mask` and add `_contact` to `side_mask`.

2. **Stage K — Ridge Spine Extraction & `X-index`** (`lines 3232–3270`):
   - Allocate `ridge_skeleton = zeros(H, W, uint8)` and `ridge_skel_map = zeros(H, W, uint16)`.
   - If `countNonZero(ridge_mask) > 0`: run `connectedComponentsWithStats(ridge_mask, 8)`.
   - For each component `i = 1..n-1` with `area >= minAreaPx`:
     - Crop `compCrop`, call `extractPatchSpine(cv, compCrop, w, h, minLenPx)`.
     - For each returned segment, offset by `(x, y)` to global coords, draw onto `ridge_skeleton` (`color=255, thickness=lineThickPx`) and `tempSkel` (`color=1, thickness=1`), add to `ridge_skel_map`, append to `ridge_spine_pts_list`.
   - Compute `X-index`: threshold `ridge_skel_map > 1` -> `connectedComponentsWithStats(..., 8)` -> count components with `area >= 5`.

3. **Stage L — Post-Processing (3D Geometry & Ecological Indices)** (`lines 3271–3282`):
   - Call `recalculate_3d_side_geometry()` (uses existing `fissure_depth_records` if any, `side_mask`, `fissure_metrics`, `pxPerCm`).
   - Call `compute_ecological_indices()` (`rugosity_index`, `fissure_orientation_vector`, `depth_to_width_ratio`).

### 3.2 Interactive Fissure Depth & 3D Side Area Workflow
1. User clicks `+ Add fissure depth (click)` -> `mode = 'ADD_DEPTH'`.
2. Left-click on canvas converts to image coords `p`, searches all `fissureSpinePts[fid][segIdx]` via `_project_point_on_polyline`.
3. If nearest `dist * view.scale <= 35` canvas px, prompt modal for `depth_mm` (`0.1..500.0`).
4. Extract sub-segment spanning `±1.0 * pxPerCm` px (`<= 2 cm` total) along `target_seg` around `p` (`_extract_subsegment`), store depth record, recalculate 3D side area and ecological indices, redraw canvas (white outline + blue polyline).
5. Hovering over depth sub-segments (`dist * scale < 20` px) shows tooltip; right-clicking (`dist * scale <= 25` px) offers deletion, which recalculates 3D side area and ecological indices.

### 3.3 Rectification & Calibration Workflow
1. Load raw image (`pxPerCm = null`, `lines = []`, `currentLine = null`).
2. User clicks `1. Draw ruler path (TOP)` -> `mode = 'DRAW_POLYLINE'`; left-clicks add vertices, right-click (with `>= 2` vertices) runs `detectTicksAlongPolyline()` and initializes `currentLine = { polyline, points, cmCoords: [] }`.
3. Optional: adjust sensitivity slider (`1..100`, default `70`) or toggle `Edit tick marks (+/- points)` (`mode = 'EDIT_POINTS'`): hover projects cursor onto polyline (`dist * scale < 35`), left-click inserts and sorts by arc-length parameter, right-click deletes nearest point (`dist * scale < 25`).
4. User clicks `Calibrate scale (2 points)`: `CALIB_P1` -> `CALIB_P2` -> modal asks physical distance (`cm`, default `abs(idx2 - idx1)`, min `0.1`) -> populates `cmCoords` linearly, appends `currentLine` to `lines`.
5. Repeat steps 2–4 for BOTTOM ruler (`lines.length === 2`).
6. User clicks `2. Execute rectification` -> bilinear `remap` (`INTER_CUBIC`), replaces working image (`imageData` / `HTMLImageElement`), updates `pxPerCm`, clears `lines`.

### 3.4 Cropping Workflow
- **Interactive crop:** `mode = 'CROP_START'` -> mouse down (`CROP_DRAG`) -> drag preview -> mouse up crops `x_min..x_max, y_min..y_max` if `>= 10x10` px, saves 1-level undo backup (`undoImageData`), clears all analysis masks/metrics/depths, resets view.
- **Margin crop:** Requires `pxPerCm`; reads `topMm`, `botMm`, computes `topPx = round((topMm/10) * pxPerCm)`, `botPx = round((botMm/10) * pxPerCm)`, validates `topPx + botPx < height - 10`, saves 1-level undo backup, slices rows, clears analysis.
- **Undo crop:** Restores pre-crop image, clears undo buffer, clears analysis.

---

## 4. Parameters, Formulas, and Default Values

### 4.1 UI Parameters & Defaults
| Control | Python Variable | Default | Range / Step | Notes |
|---|---|---|---|---|
| Enable side analysis | `analyze_sides_var` | `False` | Boolean | Controls Stage J ensemble vs full-complement ridge |
| Tick detection sensitivity | `sens_slider` | `70` | `1–100` (int) | Used in `detect_ticks_along_polyline` |
| Top margin (mm) | `top_crop_entry` | `0.0` | Float (`>= 0`) | Margin crop |
| Bottom margin (mm) | `bot_crop_entry` | `0.0` | Float (`>= 0`) | Margin crop |
| Fissure depth (mm) | `askfloat` | none | `0.1–500.0` | Per-fragment depth input |
| Calibration distance (cm) | `askfloat` | `abs(idx2 - idx1)` | `>= 0.1` | 2-point ruler calibration |
| Metadata orientation | `extra_metadata["Orientation"]` | `"North"` | `"North"` \| `"South"` | Metadata modal |

### 4.2 Exact Mathematical Formulas

1. **Normalization `_norm01(arr, mask)`** (lines 3099–3105):
   $$\text{vals} = \{ \text{arr}[p] \mid \text{mask}[p] > 0 \}, \quad v_{\min} = \min(\text{vals}), \quad v_{\max} = \max(\text{vals})$$
   $$\text{out}[p] = \begin{cases} \operatorname{clip}\!\left(\frac{\text{arr}[p] - v_{\min}}{v_{\max} - v_{\min}},\, 0,\, 1\right) & \text{if } v_{\max} > v_{\min} \\ 0 & \text{otherwise} \end{cases}$$

2. **6-Score Ridge/Side Ensemble** (lines 3107–3143):
   - Local std window: $\text{win} = \max(5, \lfloor \text{pxcm} \cdot 0.12 \rfloor)$, if even $+1$.
   - $\text{local\_std} = \sqrt{\max(0,\, \text{blur}(L_{0..1}^2) - \text{blur}(L_{0..1})^2)}$
   - $\text{score6} = 1.0 - \text{norm01}(\text{local\_std}, \text{inter\_fissure\_mask})$
   - $\text{ensemble} = \frac{s_1 + s_2 + s_3 + 1.5\, s_4 + s_5 + s_6}{7.5}$

3. **Morphological Regularization Thresholds in Stage J** (lines 3167–3198):
   - `min_ridge_area = min_area_px * 2.0`
   - `_coarse_r = max(3, round(pxcm * 0.30))` (if even $+1$)
   - `_min_ridge_blob = max(int(min_area_px * 3), 50)`
   - `_min_side_blob = max(int(min_area_px * 2), 30)`

4. **X-Index** (lines 3262–3269):
   - Count 8-connected components of `(ridge_skel_map > 1)` with `CC_STAT_AREA >= 5`.

5. **3D Side Area (`recalculate_3d_side_geometry`)** (lines 1993–2038):
   - $\text{side\_area\_2d} = \frac{\text{countNonZero}(\text{side\_mask})}{\text{pxcm}^2}$
   - $\text{avg\_side\_width\_2d} = \frac{\text{side\_area\_2d}}{2 \cdot \sum m[\text{"length\_cm"}]}$
   - For each depth record $r$: $\text{side\_width\_3d}_r = \sqrt{d_r^2 + \text{avg\_side\_width\_2d}^2}$, contribution $= \text{side\_width\_3d}_r \cdot (2 \cdot L_r)$
   - Unmeasured: $L_{\text{unmeas}} = \max(0,\, \sum m[\text{"length\_cm"}] - \sum L_r)$, contribution $= \text{avg\_side\_width\_2d} \cdot (2 \cdot L_{\text{unmeas}})$
   - $\text{estimated\_3d\_side\_area\_cm2} = \sum_r \text{side\_width\_3d}_r \cdot (2 L_r) + \text{avg\_side\_width\_2d} \cdot (2 L_{\text{unmeas}})$
   - $\text{ratio\_3d\_vs\_2d} = \text{estimated\_3d\_side\_area\_cm2} / \text{side\_area\_2d}$ (or `1.0` if `side_area_2d <= 0`).

6. **Ecological Indices (`compute_ecological_indices`)** (lines 3299–3337):
   - **Rugosity Index (`RI`):** $\operatorname{round}\!\left(\frac{\text{ridge\_area\_cm2} + \text{estimated\_3d\_side\_area\_cm2}}{\text{img\_area\_cm2}},\, 4\right)$ (requires `estimated_3d_side_area_cm2 !== None` and `img_area_cm2 > 0`; note when `analyzeSides` is ON and `side_mask` is non-empty with 0 depth records, `estimated_3d_side_area_cm2 === side_area_2d`).
   - **Orientation Vector (`σ`):** $\theta_i = \operatorname{radians}(m_i[\text{"orientation\_deg"}])$, $\bar{s} = \operatorname{mean}(\sin\theta_i)$, $\bar{c} = \operatorname{mean}(\cos\theta_i)$, $R = \min(\sqrt{\bar{s}^2 + \bar{c}^2},\, 1 - 10^{-10})$, $\sigma = \operatorname{round}(\operatorname{degrees}(\sqrt{-2\ln(R)}),\, 2)$.
   - **Depth/Width Ratio (`D/W`):** $\operatorname{round}(\operatorname{mean}(\text{fissure\_depths.values()}) / \operatorname{mean}(m[\text{"mean\_width\_cm"}]),\, 4)$.

7. **Inner Bark Thickness** (lines 940, 3402):
   - $\text{inner\_mm} = \text{float}(\text{Bark\_thickness\_mm}) - (\text{mean\_depth\_cm} \cdot 10.0)$ (formatted `.2f` in stats panel, `.4f` in CSV).

8. **DBH Auto-Calculation** (line 842):
   - $\text{DBH\_cm} = \text{Circumference\_cm} / \pi$ (formatted `.2f`).

9. **Tick Detection** (lines 1655–1686):
   - `inv = 255 - profile`, `smoothed = convolve(inv, [0.25, 0.5, 0.25], mode='same')`
   - `threshold = p_min + max(1.0, p_max - p_min) * ((100.0 - sens_val) / 100.0) * 0.85`
   - `min_dist_px = max(2, int(len(sampled_pts) / 450))`
   - Local peak: `smoothed[i] > smoothed[i-1] && smoothed[i] >= smoothed[i+1] && smoothed[i] > threshold` with greedy peak replacement within `min_dist_px`.

10. **Rectification** (lines 1784–1833):
    - `px_per_cm_A = sum(hypot(diff(ptsA))) / (cmA[-1] - cmA[0])` (same for B), `target_pxcm = (px_per_cm_A + px_per_cm_B) / 2.0`
    - `out_w = round((max_cm - min_cm) * target_pxcm)`, `out_h = round(mean(norm(ptsB[0]-ptsA[0]), norm(ptsB[-1]-ptsA[-1])))`
    - `map_x(i, j) = (1 - v_i) * interp(target_cm_x[j], cmA, ptsA.x) + v_i * interp(target_cm_x[j], cmB, ptsB.x)` (likewise `map_y`).

---

## 5. Required Inputs, Intermediate Data, and Outputs

### 5.1 Worker Pipeline (`runAnalysisPipeline`)
- **Inputs:** `rgbaBuffer`, `width`, `height`, `{ pxPerCm, fissureTone, kernelCm, minAreaCm2, minSpineLengthCm, analyzeSides, includeIntermediateMasks }`.
- **Intermediate Data (inside worker, freed in `try/finally`):**
  - `bgrMat` (`CV_8UC3`), `labMat` (`CV_8UC3`), `fissureMaskMat` (`CV_8UC1`), `interFissureMat` (`CV_8UC1`), `score1..score6` (`Float32Array`), `ensemble` (`Float32Array`), `ridgeMaskMat`, `sideMaskMat`, `ridgeSkeletonMat`, `ridgeSkelMap` (`Uint16Array`).
- **Transferred Outputs (`Transferable` `ArrayBuffer`s + plain JSON):**
  - Existing Phase 2 outputs (unchanged): `fissureMask`, `fissureSkeleton`, `intermediateMasks`, `fissureMetrics`, `fissureSpinePts`, `vIndex`, `reddishBrownDetected`, `summary`.
  - New Phase 3 outputs: `ridgeMask` (`Uint8Array`), `sideMask` (`Uint8Array`), `ridgeSkeleton` (`Uint8Array`), `ridgeSpinePtsList` (`Array<Array<[number, number]>>`), `xIndex` (`number`), extended `summary` (`ridgeAreaCm2`, `ridgeCoveragePct`, `sideAreaCm2`, `sideCoveragePct`, `xIndex`, `xIndexPerM2`).

### 5.2 Application State (`AppState`) Additions
- `params.analyzeSides` (`boolean`, default `false`).
- `analysis.ridgeMask`, `analysis.sideMask`, `analysis.ridgeSkeleton` (`{ data: Uint8Array, width, height } | null`), `analysis.ridgeSpinePtsList`, `analysis.xIndex`, `analysis.ratio3dVs2d`.
- `crop`: `{ undoImageData: ImageData | null, topMarginMm: number, botMarginMm: number }`.
- `rectification`: `{ sensitivity: 70, lines: [], currentLine: null, tempPolyline: [], calibRef1Idx: null, calibRef2Idx: null, previewTickPt: null, previewTickNormal: null }`.
- `view.zoomBoxActive` (`boolean`), `zoomBoxStart`, `zoomBoxEnd`.
- `hoverDepthId` (`number | null`).

### 5.3 `.bark` Archive & CSV Schema
- **`.bark` ZIP (`compression: DEFLATE`):** `image.png`, optional `fissure_mask.png`, `ridge_mask.png`, `side_mask.png`, `skeleton.png`, and `session.json` with all 27 fields matching Python lines 3543–3573 (`version: "32.0"`).
- **Single-row CSV:** Exact 34 columns already defined in `CSV_HEADERS` ([src/io/csv.js](file:///d:/Kutatás/ELTE/kérgek/kvantitativ/szoftver/src/io/csv.js#L31-L45)).

---

## 6. Python-to-JavaScript Compatibility Assessment

| Python / OpenCV / NumPy Operation | Browser / OpenCV.js (`@techstark/opencv-js` 4.12.0-release.1) Status | Strategy |
|---|---|---|
| `cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8,8))` | **API difference:** `cv.createCLAHE` is `undefined` in OpenCV.js; tested `new cv.CLAHE(2.0, new cv.Size(8, 8))` + `.apply(src, dst)` + `.delete()` works identically. | Wrap `new cv.CLAHE(...)` inside `try/finally`. |
| `cv2.blur(l_f32, (win, win))` | **Direct:** Tested `cv.blur` on `CV_32F` works in OpenCV.js. | Direct port. |
| `cv2.resize(..., INTER_AREA / INTER_LINEAR)` | **Direct:** `cv.resize`, `cv.INTER_AREA`, `cv.INTER_LINEAR` all available. | Direct port. |
| `cv2.distanceTransform`, `cv2.kmeans`, `cv2.dilate`, `cv2.subtract`, `cv2.bilateralFilter` | **Direct:** All verified present in OpenCV.js. | Direct port (`KMEANS_PP_CENTERS` non-determinism noted). |
| `cv2.remap(..., INTER_CUBIC)` | **Direct:** Verified working on 1-channel and 3-channel `CV_8U` Mats with `CV_32FC1` maps. | Run `rectify()` in Web Worker for large images (`>10 MP`) to keep UI responsive. |
| `np.convolve(inv_profile, [0.25, 0.5, 0.25], mode='same')` & `np.interp` | **JS typed array:** No NumPy in JS. | Direct 10-line JS `convolveSame` and piecewise-linear `interp1D`. |
| `cv2.imencode('.png')` / `cv2.imdecode` | **Absent:** `cv.imencode` and `cv.imdecode` are `undefined` in OpenCV.js. | Use browser `OffscreenCanvas.convertToBlob` / `canvas.toBlob` (PNG encode) and `createImageBitmap` / `Image()` (PNG decode), plus `jszip` (local npm dep). |
| `zipfile.ZipFile` | **Absent natively:** | Install `jszip` as local npm dependency (no CDN). |
| `tkinter` `messagebox` / `simpledialog` / `tk.Menu` context menu | **Browser UI:** | Use `src/ui/modals.js` async modals and custom DOM context menu for right-click depth deletion. |
| **Memory & Performance** | Score 1–6 float32 arrays + Mats on e.g. 4000×3000 px = ~290 MB peak if all kept live simultaneously. | Compute `score1..score6` sequentially and accumulate directly into `ensemble` (`Float32Array`), deleting each `cv.Mat` immediately after use. Run Stage J/K in the existing `analysis.worker.js`. |

---

## 7. Dependencies Between Processing Stages

```mermaid
flowchart TD
  Load[Image Load / Pre-rectified] --> Rect[Rectification & Tick Calibration]
  Load --> Crop[Interactive / Margin Crop]
  Rect --> Crop
  Crop --> P2[Phase 2: Fissure Pipeline Stages A–I]
  P2 --> StageJ[Stage J: Ridge/Side Classification]
  StageJ --> StageK[Stage K: Ridge Spines & X-Index]
  StageJ --> Depth[Interactive Depth Measurement ADD_DEPTH]
  P2 --> Depth
  StageK --> StageL[Stage L: 3D Side Geometry & Ecological Indices]
  Depth --> StageL
  StageL --> Stats[Full Statistics Display & Overlays]
  Stats --> Export[CSV Export / .bark Session Save / Canvas PNG]
  Meta[Additional Metadata Modal] --> Stats
  Meta --> Export
```

- **Hard dependencies:**
  - Stage J requires `fissureMask` (smoothed), unfiltered `labMat`, `bgrMat`, `pxPerCm`, `minAreaPx`, `smoothRadius`.
  - Stage K requires `ridgeMask`, `minAreaPx`, `minLenPx`, `lineThickPx`.
  - `ADD_DEPTH` requires `fissureMetrics` and `fissureSpinePts` (`>= 1` spine).
  - `recalculate_3d_side_geometry` requires `analyzeSides === true`, non-empty `sideMask`, `fissureMetrics`, and `pxPerCm`.
  - `compute_ecological_indices` runs after `recalculate_3d_side_geometry` and reads `ridgeMask`, `estimated_3d_side_area_cm2`, `fissureMetrics`, `fissureDepths`.
  - `save_bark_session` and `export_csv_results` depend on all state slices (`image`, `pxPerCm`, `metadata`, `analysis`, `overlays`, `params`).

---

## 8. Proposed Implementation Sequence

Grouped into **5 cohesive steps** to avoid over-fragmentation while keeping each step cleanly testable against Python v37.

### Step 1: Ridge/Side Classification, Ridge Spines & X-Index (`Stage J & Stage K`)
- **Functionality:** `analyzeSides` parameter checkbox (`OFF` default), `_norm01`, 6-score ensemble, K=2 K-means, tone constraint, coarse morphology, full-coverage & side-between-fissure-and-ridge enforcement, ridge spine extraction, `ridgeSkeleton`, `xIndex`, and Ridge/Side/Ridge-spine overlay rendering in `CanvasView.js`.
- **Python Functions:** `_execute_fissure_detection` lines 3088–3270, `_norm01`, `refresh` lines 1216–1239.
- **Browser Files:**
  - Create `src/algorithms/ridgeSideClassify.js`
  - Modify `src/algorithms/fissurePipeline.js` (append optional Stage J/K hook after Stage I without altering Stages A–I), `src/workers/analysis.worker.js` (transfer new buffers), `src/state/AppState.js`, `src/image/CanvasView.js`, `index.html`, `src/ui/panels.js`, `src/main.js`, `src/i18n/en.js`, `src/i18n/hu.js`.
- **Dependencies:** Phase 2 pipeline.
- **Validation:** Compare `ridge_mask`, `side_mask`, `ridge_skeleton`, and `x_index` against Python v37 on identical test images (both `analyzeSides=false` and `analyzeSides=true`).
- **Risks:** `cv.kmeans` seed variance on borderline ensemble pixels; `new cv.CLAHE` memory cleanup; peak RAM on high-MP images if `score1..score6` aren't accumulated incrementally.

### Step 2: Interactive Fissure Depth, 3D Side Geometry, Ecological Indices & Metadata
- **Functionality:** `ADD_DEPTH` canvas mode, polyline projection & `<= 2 cm` sub-segment extraction, depth modal, hover tooltip, right-click delete context menu, `recalculate_3d_side_geometry`, `compute_ecological_indices` (`RI`, `σ`, `D/W`), `Additional metadata` modal (auto `DBH = circ / π`), and complete grouped Statistics display (`RIDGE`, `SIDE`, `3D RECONSTRUCTION`, `ECOLOGICAL INDICES`).
- **Python Functions:** `enable_add_depth_mode`, `handle_add_depth_click`, `_project_point_on_polyline`, `_extract_subsegment`, `_cancel_fissure_depth`, `on_mouse_move` (depth hover), `on_right_click` (depth menu), `recalculate_3d_side_geometry`, `compute_ecological_indices`, `open_metadata_dialog`, `update_stats_display`, `draw` (depth overlays).
- **Browser Files:**
  - Create `src/algorithms/geometry.js` (pure `_project_point_on_polyline`, `_extract_subsegment`) and `src/algorithms/ecologicalIndices.js` (pure `recalculate3dSideGeometry`, `computeEcologicalIndices`).
  - Modify `src/state/AppState.js`, `src/image/CanvasView.js`, `src/ui/modals.js`, `src/ui/panels.js`, `src/main.js`, `index.html`, `src/i18n/en.js`, `src/i18n/hu.js`.
- **Dependencies:** Step 1 (`sideMask`, `ridgeMask`, `xIndex`) and Phase 2 (`fissureMetrics`, `fissureSpinePts`).
- **Validation:** Unit test `recalculate3dSideGeometry` & `computeEcologicalIndices` against Python v37 exact numerical outputs on recorded synthetic & real depth click coordinates; verify `RI`, `σ`, `D/W`, and `Inner bark thickness`.
- **Risks:** Preserving exact Python `rec_id` and un-deduplicated length behavior (see Section 10.2).

### Step 3: Cropping, Box Zoom & Perspective Rectification Workflow
- **Functionality:** Interactive rectangle crop, mm margin crop, 1-level undo crop; interactive Box Zoom tool; full 2-ruler perspective rectification (`DRAW_POLYLINE`, `detect_ticks_along_polyline` with sensitivity slider, `EDIT_POINTS` add/delete with normal preview, 2-point calibration, bilinear `cv.remap` inside Web Worker, `update_rectification_ui_state` state machine).
- **Python Functions:** `start_polyline`, `detect_ticks_along_polyline`, `toggle_edit_points_mode`, `sort_points_along_polyline`, `start_calibration`, `get_nearest_point_index`, `execute_calibration`, `clear_current`, `update_calstatus`, `update_rectification_ui_state`, `rectify`, `enable_interactive_crop`, `execute_interactive_crop`, `crop_margins`, `undo_crop`, `toggle_zoom_mode`, `on_left_drag`/`on_left_release` (box zoom), `draw_line_data`.
- **Browser Files:**
  - Create `src/algorithms/rectification.js` (pure `detectTicksAlongPolyline`, `computeRectificationMaps` + `cv.remap` helper) and `src/image/cropUtils.js`.
  - Modify `src/workers/analysis.worker.js` & `workerClient.js` (add `detect-ticks` and `rectify` worker messages), `src/state/AppState.js`, `src/image/CanvasView.js`, `index.html`, `src/ui/panels.js`, `src/ui/modals.js`, `src/main.js`, `src/i18n/en.js`, `src/i18n/hu.js`.
- **Dependencies:** `ImageLoader`, `CanvasView`, `workerClient` (independent of Steps 1–2 scientifically, though crop/rectify clears analysis state from Steps 1–2).
- **Validation:** Compare tick coordinates, calibrated `pxPerCm`, and rectified pixel dimensions (`out_w × out_h`) + pixel similarity against Python `rectify()` on a skewed bark microquadrat image with two rulers.
- **Risks:** Replacing `HTMLImageElement` cleanly after crop/rectify (`canvas.toBlob` -> new `Image` + `imageData`), worker memory on large `remap` images, touch vs mouse interactions on ruler/crop modes.

### Step 4: `.bark` ZIP Session Save/Load, CSV Export/Merge & Enhanced Canvas PNG Export
- **Functionality:** Local `jszip` dependency for full Python-compatible `.bark` ZIP save/load (restoring all masks, `session.json`, `ridge_skeleton` re-rasterisation, and UI states); 34-column single-row CSV export matching `CSV_HEADERS`; multi-file CSV merger; Canvas PNG export matching rendered annotations (scale frame, rulers, depth highlights) + Help/About dialogs.
- **Python Functions:** `save_bark_session`, `load_bark_session`, `export_csv_results`, `merge_csv_files`, `export_canvas_image`, `show_user_manual`, `show_about`.
- **Browser Files:**
  - Install `jszip` in `package.json`.
  - Modify `src/io/session.js`, `src/io/csv.js`, `src/main.js`, `src/ui/modals.js`, `src/i18n/en.js`, `src/i18n/hu.js`.
- **Dependencies:** Steps 1–3 (full state fields populated).
- **Validation:** Round-trip test: open a `.bark` file exported by Python v37 in the browser, verify identical stats & masks; export `.bark` and `.csv` from browser and open both in Python v37 to verify 100% schema/format interoperability.
- **Risks:** Grayscale mask PNG encoding in browser (`RGBA` PNG from `<canvas>` must decode cleanly in Python `cv2.imdecode(..., cv2.IMREAD_GRAYSCALE)` — alpha channel or RGB-to-gray luminance must produce `0`/`255`, i.e. write `[v, v, v, 255]` so `IMREAD_GRAYSCALE` yields exact `v`!).

### Step 5: End-to-End Validation, Automated Testing & Documentation
- **Functionality:** Expand `tests/` with unit tests for `ridgeSideClassify`, `ecologicalIndices`, `geometry`, `rectification`, `csv`, and `session`; cross-validate all outputs on real bark microquadrat images against Python v37; update `README.md`, `docs/ARCHITECTURE.md`, `docs/IMPLEMENTATION_STATUS.md`, and produce Phase 3 validation report.
- **Dependencies:** Steps 1–4.

---

## 9. Validation Strategy

1. **Unit & Synthetic Invariant Tests (`node --test`):**
   - `ridgeSideClassify`: verify `analyzeSides=false` produces exact complement (`ridge | fissure == all`), `analyzeSides=true` preserves full coverage (`fissure | ridge | side == all`, pairwise disjoint) and guarantees 0 direct 8-neighbor contact between `fissure` and `ridge` after enforcement.
   - `geometry` & `ecologicalIndices`: verify `_project_point_on_polyline`, `_extract_subsegment` arc-length clamping (`<= 2 cm`), `recalculate3dSideGeometry`, `RI`, `σ`, and `D/W` match Python reference calculations to `< 1e-4`.
   - `rectification`: verify tick peak detection, arc-length point sorting, and `out_w`/`out_h`/`target_pxcm` computation.
   - `csv` & `session`: verify 34-column CSV escaping/ordering and `.bark` ZIP structure + Python `IMREAD_GRAYSCALE` mask encoding (`[v, v, v, 255]`).
2. **Real Bark Image Cross-Validation Against Python v37:**
   - Run `microquadrat_analyzer - ridge detection_v37.py` and the browser app on the same set of real bark microquadrat images (raw with rulers + pre-rectified, covering `Dark`, `Reddish-brown`, `Mixed`, `Light`, with `analyzeSides=True` and measured depths).
   - Compare: rectified `pxPerCm` & dimensions, `ridge_mask` & `side_mask` Jaccard overlap (note K-means `K=2` seed sensitivity), `x_index` & `v_index`, `estimated_3d_side_area_cm2`, `RI`, `σ`, `D/W`, and all 34 CSV columns.
   - Test `.bark` cross-loading in both directions (Python → Browser and Browser → Python).

---

## 10. Known Technical Risks & Unresolved Questions

### 10.1 Technical & Compatibility Risks
1. **K-means non-determinism in Stage J (`K = 2`):** C++ OpenCV vs OpenCV.js WASM PRNG seeds differ, which can shift `threshold_val` slightly on low-contrast bark ensembles.
2. **Peak WASM / JS Heap Memory on Large Images:** Computing 6 float32 score maps + intermediate `cv.Mat`s on >12 MP photos inside a 32-bit WASM heap (`MAXIMUM_MEMORY = 1 GB` in `@techstark/opencv-js`) can trigger OOM if arrays aren't streamed/reused and `Mat`s freed immediately.
3. **Browser Canvas PNG Mask Encoding for `.bark` Interop:** Browser `<canvas>` exports 4-channel RGBA PNGs; writing `[0,0,0,0]` for background in `fissure_mask.png` would still read RGB `[0,0,0]` in `cv2.imdecode(..., IMREAD_GRAYSCALE)`, while writing `[255,255,255,255]` ensures grayscale `255` in Python. Premultiplied alpha edge artifacts must be avoided by using `alpha = 255` everywhere.
4. **TIFF / BMP Format Gap:** Python v37 opens `.tif`, `.tiff`, `.bmp` via `cv2.imdecode`. Browser `Image()` handles PNG/JPEG (and BMP in most Chromium/Firefox builds, though not Safari/spec-guaranteed), and cannot decode TIFF natively without bundling a local decoder (e.g. `geotiff`).

### 10.2 Suspected Scientific / Algorithmic Bugs in Python v37 (Recorded Separately — Do Not Alter Without Author Approval)
1. **Depth `rec_id` collision after deletion (`lines 1600, 1972, 1986`):** `rec_id = len(self.fissure_depth_records) + 1` collides with existing IDs if an earlier depth record was cancelled via `_cancel_fissure_depth()`, causing `self.fissure_depths[rec_id]` to overwrite a surviving measurement.
2. **Overlapping depth sub-segments in 3D side area (`lines 2024–2035`):** Multiple depth clicks within 2 cm on the same spine sum `rec_len` twice into `total_3d_area` and reduce `unmeasured_len_cm = max(0, total_spine_length_cm - total_measured_len_cm)` globally rather than per-interval.
3. **Axial vs. directional circular standard deviation (`lines 3313–3322`):** `orientation_deg` is undirected (`0°–180°`), so computing `mean(sin(θ))` and `mean(cos(θ))` without doubling `2θ` treats `1°` and `179°` as nearly opposite instead of nearly parallel.
4. **`Sample_ID` empty string fallback in CSV (`lines 3398, 3423`):** `meta.get("ID", img_name)` returns `""` whenever the user did not enter a custom ID because `self.extra_metadata["ID"]` is initialized as `""` (not absent).
5. **`ridge_skeleton` & `show_ridge_spine_var` in `.bark` sessions (`lines 3525–3573, 3639–3648`):** `ridge_skeleton.png` is not stored in `.bark` (re-rasterised from `ridge_spine_pts` on load), and `show_ridge_spine_var` is omitted from `session.json`.

### 10.3 Unresolved Questions for Project Owner
1. Should Phase 3 strictly reproduce the 5 Python v37 quirks listed in §10.2 for 100% parity, or should any of them (e.g. monotonic `rec_id` or `Sample_ID` empty-string fallback) be fixed in both Python and JS?
2. Is TIFF image loading required in Phase 3 (requiring a locally bundled decoder like `geotiff`), or should browser input remain PNG/JPEG (plus optional BMP)?
3. Can reference real bark microquadrat images (raw + pre-rectified) and Python v37 `.bark` / `.csv` exports be provided to execute the Phase 3 cross-validation suite?
