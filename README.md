# Bark Microquadrat Quantitative Analyzer — Browser Edition

**v37.0 (Ridge & Side Edition)**

A browser-based scientific image analysis tool for bark microquadrat studies. This is the web port of the original Python desktop application (`microquadrat_analyzer - ridge detection_v37.py`).

> **Development status:** Phase 2 (first scientific image-processing pipeline) is implemented: tone-specific fissure segmentation, mask fusion, connected-component filtering, patch-level spine extraction, fissure skeleton & V-index calculation, and Web Worker OpenCV.js execution. Ridge/side classification, 3D geometry, rectification, `.bark` sessions, and CSV export are scheduled for subsequent phases. See [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) for details.

---

## Quick Start

### Prerequisites

- [Node.js](https://nodejs.org/) v18 or later
- npm v9 or later

### Local development

```bash
# Install dependencies
npm install

# Start the development server
npm run dev
```

The application opens at **http://localhost:5173** by default.

### Production build

```bash
npm run build
```

Output is placed in the `dist/` directory. This generates a fully static application that can be deployed anywhere.

### Preview the production build locally

```bash
npm run preview
```

---

## Deployment to GitHub Pages

1. Build the application:
   ```bash
   npm run build
   ```

2. Push the contents of `dist/` to the `gh-pages` branch of your repository, **or** configure GitHub Actions to build and deploy automatically.

3. If your repository is at `https://github.com/username/reponame`, set the base path before building:
   ```bash
   VITE_BASE_PATH=/reponame/ npm run build
   ```

   Alternatively, edit `vite.config.js` and set `BASE_PATH` directly.

---

## Project Structure

```
bark/
├── index.html                 # HTML entry point
├── package.json
├── vite.config.js
├── README.md
│
├── public/                    # Static assets (copied verbatim to dist/)
│   └── favicon.svg
│
├── src/
│   ├── main.js                # Application entry point (orchestration only)
│   │
│   ├── styles/                # CSS — strictly separated by concern
│   │   ├── base.css           # Design tokens, reset, typography
│   │   ├── layout.css         # Top bar, three-column layout
│   │   ├── panels.css         # Left & right panel internals
│   │   ├── canvas.css         # Canvas area, toolbar, statusbar
│   │   └── components.css     # Reusable components (toasts, modals, etc.)
│   │
│   ├── i18n/                  # Internationalisation
│   │   ├── index.js           # Translation engine (t(), setLanguage(), etc.)
│   │   ├── en.js              # English strings (default)
│   │   └── hu.js              # Hungarian strings
│   │
│   ├── state/
│   │   └── AppState.js        # Central reactive state store
│   │
│   ├── image/
│   │   ├── ImageLoader.js     # Local image loading & decoding (PNG, JPEG)
│   │   ├── imageUtils.js      # ImageData extraction & mask-to-canvas helpers
│   │   └── CanvasView.js      # Canvas rendering: zoom, pan, overlays, patch highlight
│   │
│   ├── ui/
│   │   ├── panels.js          # Left & right panel controllers, parameters, patch inspector
│   │   ├── topbar.js          # Top bar controller
│   │   ├── modals.js          # Modal dialog helpers
│   │   └── toast.js           # Toast notification system
│   │
│   ├── algorithms/
│   │   ├── index.js           # Algorithm exports & worker pipeline entry
│   │   ├── opencvLoader.js    # Explicit OpenCV.js WASM initialization wrapper
│   │   ├── cvUtils.js         # Mat/RGBA helpers, 2D PCA, mask-constrained BFS, de-islanding
│   │   ├── segmentation.js    # Tone-specific segmentation (Dark, Reddish-brown, Light, Mixed)
│   │   ├── spineExtraction.js # Patch-level spine extraction (_extract_patch_spine port)
│   │   ├── thinning.js        # Zhang-Suen morphological thinning (ximgproc replacement)
│   │   └── fissurePipeline.js # Integrated Phase 2 fissure pipeline & metrics
│   │
│   ├── workers/
│   │   ├── analysis.worker.js # Dedicated Web Worker hosting OpenCV.js
│   │   └── workerClient.js    # Main-thread worker lifecycle & job client
│   │
│   ├── io/
│   │   ├── session.js         # .bark session import/export (stub)
│   │   └── csv.js             # CSV export/merge (stub)
│   │
│   └── utils/
│       └── index.js           # General-purpose utilities
│
├── tests/
│   └── algorithms.test.js     # Node unit tests for Phase 2 algorithms
│
└── docs/
    ├── IMPLEMENTATION_STATUS.md
    ├── ARCHITECTURE.md
    └── Phase2_Implementation_Report.md
```

---

## Module Communication

```
main.js (orchestrator)
   │
   ├─► i18n/index.js          String translations
   ├─► state/AppState.js      Read/write application state
   ├─► image/ImageLoader.js   Load & decode image files
   ├─► image/CanvasView.js    Draw & interact with canvas
   └─► ui/                    Update DOM panels & controls
          ├── panels.js
          ├── topbar.js
          ├── modals.js
          └── toast.js
```

**Data flow principle:** Algorithm modules receive plain-object inputs and return plain-object results. They do not import AppState. The UI modules subscribe to AppState changes and update the DOM accordingly. The main.js orchestrator connects these layers.

---

## Languages

The application supports:

| Code | Language   | Status    |
|------|------------|-----------|
| `en` | English    | Complete  |
| `hu` | Hungarian  | Complete  |

The active language is selected using the **EN / HU** buttons in the top right of the application.

To add a new language:
1. Create `src/i18n/<code>.js` with translated strings (copy `en.js` as a template).
2. Import and register it in `src/i18n/index.js`.

---

## Browser Compatibility

Requires a modern evergreen browser:
- Chrome / Edge 90+
- Firefox 90+
- Safari 15+

The application does **not** require any browser extensions or plugins.

---

## Privacy

All image processing is performed **locally in your browser**. No images, analysis data, or metadata are ever uploaded to any external server.

---

## Technical Notes

### TIFF support

TIFF files are **not yet supported** in the browser edition. Browser-native `<canvas>` and `Image()` elements do not decode TIFF files. Future support will require a third-party decoder library (e.g. `geotiff.js`), which must be bundled locally (not loaded from a CDN).

### OpenCV.js integration (Phase 2)

Scientific image-processing algorithms run locally using **`@techstark/opencv-js` (v4.12.0-release.1)** bundled inside a dedicated ES module Web Worker (`src/workers/analysis.worker.js`), with zero external CDN requests. See [docs/Phase2_Implementation_Report.md](docs/Phase2_Implementation_Report.md) for architecture and compatibility details.

### Running unit tests

```bash
npm test
```

Runs `node --test tests/*.test.js` covering PCA, line-in-mask validation, BFS routing, Zhang–Suen thinning, Y/X branch spine extraction, and end-to-end synthetic fissure pipeline runs.

---

## Credits

**Original Python application:** László Zoltán  
Eötvös Loránd University, Department of Plant Systematics, Ecology and Theoretical Biology  
Contact: laszlo.zoltan@ttk.elte.hu
