# Architecture — Bark Microquadrat Quantitative Analyzer (Browser Edition)

**Target:** Browser-based scientific application (ES modules + Vite, no backend)  
**Authoritative Scientific Reference:** `microquadrat_analyzer - ridge detection_v37.py`  

---

## 1. Architectural Principles

1. **Pure ES Modules + Vanilla JS:** No frontend framework (React/Vue) or build-time magic. Every module uses standard `import`/`export`.
2. **Separation of Concerns:**
   - **HTML (`index.html`)** — Semantic structure only; no inline scripts or styles.
   - **CSS (`src/styles/`)** — Split into design tokens/reset (`base.css`), page grid (`layout.css`), sidebars (`panels.css`), viewport (`canvas.css`), and overlays/dialogs (`components.css`).
   - **State (`src/state/AppState.js`)** — Single reactive store for runtime state.
   - **Image & Canvas (`src/image/`)** — Local file decoding (`ImageLoader.js`), RGBA/mask preparation (`imageUtils.js`), and 2D canvas rendering/navigation/overlays (`CanvasView.js`).
   - **UI Controllers (`src/ui/`)** — DOM event binding and state-to-DOM synchronization.
   - **Algorithms (`src/algorithms/`)** — Pure scientific computation (no DOM, no `AppState`; explicit OpenCV `Mat` cleanup).
   - **Workers (`src/workers/`)** — Dedicated ES module Web Worker hosting `@techstark/opencv-js` and main-thread lifecycle client.
   - **I/O (`src/io/`)** — `.bark` ZIP session and CSV import/export (future phases).
   - **i18n (`src/i18n/`)** — Decoupled English/Hungarian translation tables.
3. **100% Local Processing:** No image bytes, measurements, or metadata ever leave the browser. No external CDNs are used in the final architecture.

---

## 2. Directory Structure & Module Roles

| Path | Role |
|------|------|
| `index.html` | Main HTML shell defining the top bar, 3-column layout, hidden file inputs, and script entry. |
| `vite.config.js` | Vite configuration with `base: './'` (configurable via `VITE_BASE_PATH`) and `worker: { format: 'es' }` for GitHub Pages static deployment. |
| `src/main.js` | Application bootstrap and orchestration. Wires UI events to state, image loader, and canvas view. |
| `src/state/AppState.js` | Central state store (`getState`, `setState`, `resetState`, `subscribe`). |
| `src/image/ImageLoader.js` | Local `File` validation (PNG/JPEG), `URL.createObjectURL` decoding, and metadata extraction. |
| `src/image/imageUtils.js` | Full-resolution `ImageData` extraction from `HTMLImageElement` and binary `Uint8Array` mask-to-canvas baking. |
| `src/image/CanvasView.js` | HiDPI (`devicePixelRatio`) Canvas 2D rendering, cursor-anchored zoom, right/middle-drag pan, touch pan/pinch, scale frame, high-quality photo interpolation (`imageSmoothingEnabled = scale < 3.0`), crisp (`imageSmoothingEnabled = false`) mask & skeleton overlays, selected-patch highlight, and `canvasToImage` / `imageToCanvas` coordinate transforms. |
| `src/ui/topbar.js` | Top bar actions, status indicator dot/text, language switcher (`EN`/`HU`), zoom & cursor coordinate readouts. |
| `src/ui/panels.js` | Collapsible sections, workflow nav, left-panel scale calibration & analysis parameter controls, right-panel overlay & mask-layer toggles, OpenCV status/retry, progress bar, statistics display, and per-patch inspector. |
| `src/ui/modals.js` | Promise-based modal dialogs (e.g., pre-rectified image width prompt). |
| `src/ui/toast.js` | Non-blocking toast notification queue (`info`, `success`, `warn`, `error`). |
| `src/i18n/index.js` | Translation engine (`t(key, vars)`, `setLanguage`, `applyTranslationsToDOM`). |
| `src/i18n/en.js`, `hu.js` | Locale dictionaries for English (default) and Hungarian. |
| `src/algorithms/opencvLoader.js` | Explicit OpenCV.js WASM runtime initialization wrapper (prevents Emscripten `Module.then` Promise recursion). |
| `src/algorithms/cvUtils.js` | `rgbaToBgrMat`, `computePca2D`, `isLineInMask`, typed-array `bfsToTarget`, and `smoothAndDeislandMask`. |
| `src/algorithms/segmentation.js` | Tone-specific segmentation (`segmentReddishBrown`, `segmentDarkKMeans`, `segmentLight`) and `fuseToneMasks`. |
| `src/algorithms/spineExtraction.js` | Port of Python v37 `_extract_patch_spine` (PCA slicing, Kruskal MST, chain extraction, BFS fragment connection, smoothing, `approxPolyDP`). |
| `src/algorithms/thinning.js` | Zhang–Suen morphological thinning (JS replacement for `cv2.ximgproc.thinning`). |
| `src/algorithms/fissurePipeline.js` | Integrated Phase 2 fissure pipeline (`runFissurePipeline`, `computeVIndex`) returning transferable masks, spine geometries, and metrics. |
| `src/algorithms/index.js` | Public algorithm module index and `runAnalysisPipeline` wrapper delegating to the Web Worker. |
| `src/workers/analysis.worker.js` | Dedicated ES module Web Worker loading `@techstark/opencv-js` and running `runFissurePipeline` off the main thread. |
| `src/workers/workerClient.js` | Main-thread worker lifecycle manager, explicit OpenCV readiness state, progress callbacks, and transferable buffer dispatch. |
| `src/io/csv.js` | CSV header schema (matching Python v37.0) and download/escape helpers; export stub. |
| `src/io/session.js` | `.bark` ZIP session specification and import/export stubs. |
| `src/utils/index.js` | Shared math, DOM, and filename helpers. |

---

## 3. How UI Communicates with Algorithm Modules

To keep scientific code testable, portable, and decoupled from the DOM:

1. **Algorithms are pure functions (or Worker messages):**
   - Inputs: plain data (`ImageData`, numeric parameters such as `pxPerCm`, `kernelCm`, `minAreaCm2`, `fissureTone`).
   - Outputs: plain objects/typed arrays (masks as `Uint8ClampedArray` / `ImageData`, `fissureMetrics[]`, `xIndex`, `vIndex`, `rugosityIndex`, etc.).
   - Algorithms **never** import `AppState.js` or touch `document`.
2. **Orchestration in `main.js` (or a dedicated pipeline controller):**
   - Reads current inputs from `AppState.getState()`.
   - Dispatches work to `src/algorithms/` (or a Web Worker hosting OpenCV.js).
   - Writes returned results into `AppState.setState({ analysis: ... })`.
3. **Reactive UI Updates:**
   - `CanvasView.render()` and `ui/panels.js` read from `AppState` (via `subscribe` or explicit render calls) to draw overlays and update the Statistics panel.

---

## 4. Scientific Modules & Roadmap

Implemented in Phase 2 (`src/algorithms/` & `src/workers/`):
- `opencvLoader.js` — Explicit OpenCV.js (`@techstark/opencv-js` v4.12.0-release.1) WASM initialization wrapper
- `cvUtils.js` — Mat/RGBA conversions, 2D PCA, mask-constrained BFS, morphological de-islanding
- `segmentation.js` — Tone-specific segmentation (`Dark`, `Reddish-brown`, `Light`, `Mixed`) and mask fusion
- `spineExtraction.js` — Patch-level spine extraction (`_extract_patch_spine` port) returning structured segment geometry
- `thinning.js` — Zhang–Suen morphological thinning (JS replacement for `cv2.ximgproc.thinning`)
- `fissurePipeline.js` — End-to-end Phase 2 fissure segmentation, component filtering, skeletonisation, V-index, and fissure measurements
- `src/workers/analysis.worker.js` & `workerClient.js` — Web Worker execution with transferable `Uint8Array` buffers and progress events

Planned for Phases 3–5 under `src/algorithms/`:
- `ridgeSideClassify.js` — 6-score ensemble ridge vs. side classification (`classify_ridge_and_side`), ridge spine extraction, and `X-index`
- `ecologicalIndices.js` — 3D side geometry, Rugosity Index (`RI`), orientation vector ($\sigma$), Depth/Width ratio (`D/W`)
- `tickDetection.js` — Ruler tick detection along user polyline (`detect_ticks_along_polyline`)
- `calibration.js` — 2-point scale calibration (`execute_calibration`)
- `rectification.js` — Perspective warp (`rectify`)
