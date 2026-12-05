# Maintenance Report — OpenCV Worker Initialization, Image Rendering Quality, UI Layout & Favicon

**Project:** Bark Microquadrat Quantitative Analyzer v37.0 (Ridge & Side Edition) — Browser Edition  
**Date:** 2026-12-05  
**Authoritative Scientific Reference:** `microquadrat_analyzer - ridge detection_v37.py` (unmodified)  

---

## 1. Problem A — OpenCV.js Web Worker Initialization Failure

### Root Cause
1. **Unbundled GitHub Pages Deployment:** The live GitHub Pages site (`https://zolaci.github.io/bark-microquadrat-analyzer/`) was serving the raw repository root (`main` branch `/`) instead of the Vite production build (`dist/`), because no `.github/workflows/deploy.yml` workflow existed. In an unbundled browser ES module worker, `import rawCvModule from '@techstark/opencv-js'` is a bare module specifier that fails before any worker script code executes, causing `worker.onerror` to fire with a generic `Event` (`"Web Worker error occurred."`).
2. **Diagnostic & Recovery Gaps:** `workerClient.js` did not distinguish worker startup from OpenCV WASM initialization, did not listen for `messageerror`, and had no retry mechanism if initialization failed.
3. *(Note during fix)*: Switching to dynamic `await import('@techstark/opencv-js')` inside the worker caused Vite to emit `await import("./opencv-*.js").then(n => n.o)`, which triggered the Emscripten `Module.then` infinite microtask hang. Keeping the static `import rawCvModule from '@techstark/opencv-js'` inside the ES module worker (`worker: { format: 'es' }`) avoids the thenable unwrap while bundling OpenCV.js cleanly into the worker chunk.

### Files Changed
- [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) — Added GitHub Actions workflow to run `npm ci`, `npm run build`, and deploy `dist/` to GitHub Pages.
- [`vite.config.js`](../vite.config.js) — Added `worker: { format: 'es' }`.
- [`src/workers/analysis.worker.js`](../src/workers/analysis.worker.js) — Added immediate `worker-ready` handshake, global `error` and `unhandledrejection` listeners, staged `opencv-status` reporting (`wasm` → `ready` / `error` with `stack`), and `cv.Mat`/`cv.cvtColor` readiness verification.
- [`src/workers/workerClient.js`](../src/workers/workerClient.js) — Added `spawning` / `worker-ready` / `wasm` / `ready` / `error` stage tracking, `ErrorEvent` location extraction, `messageerror` handling, and `retryAnalysisWorker()`.
- [`src/algorithms/index.js`](../src/algorithms/index.js) — Re-exported `retryAnalysisWorker`.
- [`index.html`](../index.html), [`src/ui/panels.js`](../src/ui/panels.js), [`src/main.js`](../src/main.js), [`src/styles/panels.css`](../src/styles/panels.css), [`src/i18n/en.js`](../src/i18n/en.js), [`src/i18n/hu.js`](../src/i18n/hu.js) — Added `#btn-retry-opencv` and `#opencv-error-detail` in the UI.

---

## 2. Problem B — Image Rendering Pixelation

### Root Cause
1. [`src/styles/canvas.css`](../src/styles/canvas.css) applied `image-rendering: pixelated; image-rendering: crisp-edges;` to `#main-canvas`, forcing nearest-neighbor CSS upscaling.
2. [`src/image/CanvasView.js`](../src/image/CanvasView.js) sized `_canvas.width` / `_canvas.height` in CSS pixels rather than physical device pixels (`window.devicePixelRatio`), causing HiDPI displays to upscale a 1× backing store.
3. `CanvasView.render()` did not configure `imageSmoothingEnabled` / `imageSmoothingQuality` separately for the original bark photograph versus binary masks and 1-px skeletons.

### Rendering Changes Made
- [`src/styles/canvas.css`](../src/styles/canvas.css) — Removed `image-rendering: pixelated` and `image-rendering: crisp-edges` from `#main-canvas`.
- [`src/image/CanvasView.js`](../src/image/CanvasView.js):
  - Updated `_syncCanvasSize()` to size the backing store to `Math.round(cw * dpr) × Math.round(ch * dpr)` while keeping CSS dimensions at `cw × ch`.
  - Updated `render()` to apply `_ctx.setTransform(dpr, 0, 0, dpr, 0, 0)` so all logical coordinates (`panX`, `panY`, `scale`, `canvasToImage`, `imageToCanvas`) remain in CSS pixels.
  - Enabled `_ctx.imageSmoothingEnabled = scale < 3.0` with `_ctx.imageSmoothingQuality = 'high'` for the original image, and set `_ctx.imageSmoothingEnabled = false` when compositing binary masks and skeletons so overlays stay crisp and pixel-aligned.
  - Updated `_drawSelectedPatchHighlight()` to use unrounded `panX`/`panY` matching the image transform.
  - Confirmed `extractImageData()` in `src/image/imageUtils.js` continues to extract full native `naturalWidth × naturalHeight` RGBA pixels for OpenCV processing.

---

## 3. Problem C — Move Analysis Parameters to Left Panel

### UI Layout Changes
- [`index.html`](../index.html):
  - Moved Scale & Calibration (`#scale-status-text`, `#btn-set-scale`), Fissure tone (`#select-fissure-tone`), Structuring kernel (`#slider-kernel`), Minimum fissure area (`#slider-min-area`), Minimum spine length (`#slider-min-spine`), `Run analysis` (`#btn-run-analysis`), `Clear overlays & masks` (`#btn-clear-analysis`), and `#analysis-requirements-hint` into `#left-panel` under Section `4. Quantitative Analysis` (expanded by default).
  - Kept `#right-panel` focused on `View & Overlays`, `System & Processing` (OpenCV.js status, retry button, error detail, and progress bar), `Statistics` (with `#patch-inspector`), and `Export`, with zero duplicate parameter controls.
- [`src/i18n/en.js`](../src/i18n/en.js) & [`src/i18n/hu.js`](../src/i18n/hu.js) — Added `section.systemStatus` and `btn.retryOpenCV` translations.

---

## 4. Problem D — Favicon 404 Under GitHub Pages Subpath

- [`index.html`](../index.html) uses `<link rel="icon" type="image/svg+xml" href="./favicon.svg" />` (relative path, no leading slash).
- `public/favicon.svg` is copied to `dist/favicon.svg` by Vite (`base: './'`).
- The previous 404 occurred because GitHub Pages was serving the raw repository root instead of `dist/`. Adding [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) ensures `dist/` (including `dist/favicon.svg`) is deployed to GitHub Pages.

---

## 5. Tests Performed & Results

### Verified Locally (Unit Tests, Production Build & Browser Preview)
- **`npm test`:** `9 / 9` tests in `tests/algorithms.test.js` passed.
- **`npm run build`:** Succeeded cleanly (`dist/index.html`, `dist/favicon.svg`, `dist/assets/analysis.worker-Mvnd8Q9N.js`, `dist/assets/main-B2bnUzWe.css`, `dist/assets/main-FZpDrGZ7.js`).
- **Production Preview (`http://localhost:4173/`, `1280×800` browser):**
  - `0` console errors, `0` failed network requests; `favicon.svg` returned HTTP `200`.
  - `#opencv-status-text` reached `OpenCV.js: Ready`.
  - Confirmed Analysis Parameters and Scale controls are in `#left-panel`, and `#right-panel` has `View & Overlays`, `System & Processing`, `Statistics` + `Patch inspector`, and `Export` with no duplicate parameters.
  - Loaded `bark_hires.png` (`1200 × 900 px`, `PNG`), calibrated width to `10` cm (`120.00 px/cm`), selected `Dark`, and ran full analysis (`2352 ms`): `Image Area: 75.00 cm²`, `Fissure count: 4`, `V-index: 22`, Patch Inspector populated (`#1`–`#4`).
  - Tested zoom buttons (`53%` → `66%` → `53%`), mouse-wheel zoom (`53%` → `60%`), right-drag pan, and overlay toggles (`#toggle-fissures`, `#toggle-spines`).
  - Loaded `bark_hires.jpg` (`1200 × 900 px`, `JPEG`) and verified `EN` ↔ `HU` switching (`OpenCV.js: Kész` / `OpenCV.js: Ready`).

### GitHub Pages Verification Status
- **Verified on live GitHub Pages before this maintenance push:** Confirmed the prior deployment at `https://zolaci.github.io/bark-microquadrat-analyzer/` was serving the unbuilt repository root (`index.html` referencing `./src/main.js`), explaining both the bare-specifier worker failure and `favicon.svg` 404.
- **Pending user action:** Push these changes (including `.github/workflows/deploy.yml`) to `main` and set **Settings → Pages → Source: GitHub Actions** in the GitHub repository so GitHub Pages serves the built `dist/` bundle.
