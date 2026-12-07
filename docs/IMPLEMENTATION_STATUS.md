# Implementation Status

**Last updated:** 2026-12-05  
**Current phase:** Maintenance Phase (post-Phase 2) — Worker init, HiDPI rendering, left-panel parameters, GitHub Pages deploy & favicon fix

This document tracks what is actually implemented and tested versus planned.

> **Important:** A feature is marked ✅ only when both its UI element AND its underlying functionality have been implemented and manually verified. The presence of a placeholder UI element does **not** constitute implementation.

---

## Legend

| Symbol | Meaning |
|--------|---------|
| ✅ | Implemented and tested |
| 🧪 | Implemented, not yet formally / scientifically validated on real bark data |
| 🔲 | Planned, not yet implemented |
| ❌ | Will not be implemented (with reason) |

---

## Phase 1 — Application Shell & Image Handling

| Item | Status | Notes |
|------|--------|-------|
| Vite project setup (`dev`, `build`, `preview`, `test`) | ✅ | `npm run build` and `npm test` pass |
| Modular directory structure | ✅ | `src/ui`, `src/image`, `src/algorithms`, `src/workers`, `src/i18n`, `src/state` |
| Three-column layout & top bar | ✅ | Preserved intact from Phase 1 |
| PNG / JPEG image loading & clearing | ✅ | Tested; drag-and-drop & touch gestures still marked 🧪 |
| Zoom / pan / reset view / scale frame | ✅ | HiDPI (`devicePixelRatio`) backing store + smooth photo interpolation; crisp mask/skeleton overlays |
| English / Hungarian (`EN`/`HU`) i18n | ✅ | Updated for all Phase 2 controls, progress, stats, and patch inspector |
| TIFF / BMP support | ❌ | Deferred; requires third-party local decoder |

---

## Phase 2 — First Scientific Pipeline (Fissure Detection & Spines)

### Execution & OpenCV.js infrastructure

| Item | Status | Notes |
|------|--------|-------|
| Local OpenCV.js bundling (`@techstark/opencv-js` 4.12.0-release.1) | ✅ | Bundled locally inside worker chunk; zero CDN requests |
| Explicit OpenCV.js initialization & readiness gating | ✅ | `opencvLoader.js` + `workerClient.js` distinguish worker startup, WASM load, ready, and error states; supports retry |
| Dedicated Web Worker execution (`analysis.worker.js`) | ✅ | Keeps UI thread responsive; transfers `Uint8Array` buffers zero-copy |
| Explicit OpenCV `Mat` memory cleanup (`try/finally`) | ✅ | Every Mat deleted after use |

### Scientific algorithms (`src/algorithms/`)

| Item | Status | Notes |
|------|--------|-------|
| Reddish-brown segmentation (BGR ratio + LAB a* + vertical close + H/W filter) | 🧪 | Unit-tested on synthetic buffer; real bark validation pending |
| Dark segmentation (LAB bilateral filter + K=4 K-means + close/open) | 🧪 | Unit-tested on synthetic image; real bark validation pending |
| Light segmentation (LAB L*/a*/b* + RGB guard + vertical close + H/W filter) | 🧪 | Unit-tested on synthetic buffer; real bark validation pending |
| Tone-based mask fusion (`Dark`, `Reddish-brown`, `Mixed`, `Light`) | 🧪 | Unit-tested; intermediate masks inspectable |
| Connected components & area/spine filtering | 🧪 | Preserves per-patch IDs, centroids, bboxes, metrics |
| Patch-level spine extraction (`_extract_patch_spine` port) | 🧪 | 2D PCA, slicing, Kruskal MST, chain extraction, BFS fragment connection, UF2 cycle prevention, smoothing, `cv.approxPolyDP` |
| Zhang–Suen thinning (`thinning.js`) | ✅ | Verified byte-exact (SHA-256) against Python `cv2.ximgproc.thinning` on synthetic Y-pattern |
| Fissure skeleton rasterisation & V-index | 🧪 | Thick skeleton + overlap exclusion + >=3-px branch clusters |
| Final fissure mask smoothing & de-islanding | 🧪 | `smoothAndDeislandMask` unit-tested |
| Per-fissure & aggregate fissure metrics | 🧪 | Area, length, mean/max width, orientation, aspect ratio, coverage %, vertical ratio %, count/m², V-index, V-index/m² |

### Phase 2 UI & debugging integration

| Item | Status | Notes |
|------|--------|-------|
| Left-panel controls (scale calibration, tone, kernel, min area, min spine length, run/clear) | ✅ | Matches Python v37 left-panel layout, parameter ranges, and defaults |
| Right-panel System & Processing status + Retry + Progress bar | ✅ | Shows OpenCV worker readiness, error diagnostics, retry button, and per-stage % |
| Translucent mask & opaque spine overlays on `CanvasView` | ✅ | Toggleable independently without altering original image |
| Intermediate mask layer selector (`Final`, `Fused`, `Dark`, `Reddish-brown`, `Light`) | ✅ | Inspectable for debugging & validation |
| Patch inspector (`#patch-inspector`) + canvas patch highlight | ✅ | Inspects individual patch metrics & vector spine geometry |

---

## Planned / Out of Scope for Phase 2 (Phases 3–5)

| Item | Status | Notes |
|------|--------|-------|
| Ridge/side classification (6-score ensemble) | 🔲 | Scheduled for Phase 3 |
| Ridge spine extraction & X-index | 🔲 | Scheduled for Phase 3 |
| Interactive fissure depth & 3D side geometry | 🔲 | Scheduled for Phase 3–4 |
| Full ecological indices (RI, orientation vector $\sigma$, D/W) | 🔲 | Scheduled for Phase 4 |
| Ruler polyline, auto tick detection, 2-point calibration, rectification | 🔲 | Scheduled for Phase 5 |
| Interactive & margin cropping | 🔲 | Scheduled for Phase 5 |
| `.bark` ZIP session save/load & CSV export/merge | 🔲 | Scheduled for Phase 4–5 |
| Real bark image scientific validation against Python v37 | 🔲 | Pending user-supplied reference bark images and Python v37 outputs |
