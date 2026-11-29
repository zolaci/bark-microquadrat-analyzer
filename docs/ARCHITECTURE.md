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
   - **Image & Canvas (`src/image/`)** — Local file decoding and 2D canvas rendering/navigation.
   - **UI Controllers (`src/ui/`)** — DOM event binding and state-to-DOM synchronization.
   - **Algorithms (`src/algorithms/`)** — Pure scientific computation (future phases).
   - **I/O (`src/io/`)** — `.bark` ZIP session and CSV import/export (future phases).
   - **i18n (`src/i18n/`)** — Decoupled English/Hungarian translation tables.
3. **100% Local Processing:** No image bytes, measurements, or metadata ever leave the browser. No external CDNs are used in the final architecture.

---

## 2. Directory Structure & Module Roles

| Path | Role |
|------|------|
| `index.html` | Main HTML shell defining the top bar, 3-column layout, hidden file inputs, and script entry. |
| `vite.config.js` | Vite configuration with configurable `VITE_BASE_PATH` for GitHub Pages static deployment. |
| `src/main.js` | Application bootstrap and orchestration. Wires UI events to state, image loader, and canvas view. |
| `src/state/AppState.js` | Central state store (`getState`, `setState`, `resetState`, `subscribe`). |
| `src/image/ImageLoader.js` | Local `File` validation (PNG/JPEG), `URL.createObjectURL` decoding, and metadata extraction. |
| `src/image/CanvasView.js` | Canvas 2D rendering, cursor-anchored zoom, right/middle-drag pan, touch pan/pinch, scale frame, and `canvasToImage` / `imageToCanvas` coordinate transforms. |
| `src/ui/topbar.js` | Top bar actions, status indicator dot/text, language switcher (`EN`/`HU`), zoom & cursor coordinate readouts. |
| `src/ui/panels.js` | Collapsible sections, left-panel image info & workflow step nav, right-panel overlay toggles, scale status, and statistics display. |
| `src/ui/modals.js` | Promise-based modal dialogs (e.g., pre-rectified image width prompt). |
| `src/ui/toast.js` | Non-blocking toast notification queue (`info`, `success`, `warn`, `error`). |
| `src/i18n/index.js` | Translation engine (`t(key, vars)`, `setLanguage`, `applyTranslationsToDOM`). |
| `src/i18n/en.js`, `hu.js` | Locale dictionaries for English (default) and Hungarian. |
| `src/algorithms/index.js` | Stub and integration blueprint for Phase 2+ scientific algorithms and OpenCV.js Web Worker. |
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

## 4. Where Future Scientific Algorithms Should Be Implemented

Planned modules under `src/algorithms/`:
- `tickDetection.js` — Ruler tick detection along user polyline (`detect_ticks_along_polyline`)
- `calibration.js` — 2-point scale calibration (`execute_calibration`)
- `rectification.js` — Perspective warp (`rectify`)
- `fissureDetection.js` — Tone-specific segmentation, morphological filtering, spine connection (`run_fissure_detection`)
- `ridgeSideClassify.js` — Distance-shade ridge vs. side classification (`classify_ridge_and_side`)
- `skeletonisation.js` — Medial axis / thinning for fissure & ridge spines
- `measurements.js` — Per-fissure geometry, `X-index`, `V-index`, 3D side area
- `ecologicalIndices.js` — Rugosity Index (`RI`), orientation vector ($\sigma$), Depth/Width ratio (`D/W`)

OpenCV.js will be bundled locally (e.g., `public/vendor/opencv.js`) and executed inside a dedicated Web Worker so heavy image processing never freezes the UI thread.
