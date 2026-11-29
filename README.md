# Bark Microquadrat Quantitative Analyzer — Browser Edition

**v37.0 (Ridge & Side Edition)**

A browser-based scientific image analysis tool for bark microquadrat studies. This is the web port of the original Python desktop application (`microquadrat_analyzer - ridge detection_v37.py`).

> **Development status:** This is the initial application shell (Phase 1). Scientific image processing algorithms are not yet implemented. See [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) for details.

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
│   │   └── CanvasView.js      # Canvas rendering: zoom, pan, overlays
│   │
│   ├── ui/
│   │   ├── panels.js          # Left & right panel controllers
│   │   ├── topbar.js          # Top bar controller
│   │   ├── modals.js          # Modal dialog helpers
│   │   └── toast.js           # Toast notification system
│   │
│   ├── algorithms/
│   │   └── index.js           # Algorithm stubs + documentation (Phase 2+)
│   │
│   ├── io/
│   │   ├── session.js         # .bark session import/export (stub)
│   │   └── csv.js             # CSV export/merge (stub)
│   │
│   └── utils/
│       └── index.js           # General-purpose utilities
│
└── docs/
    ├── IMPLEMENTATION_STATUS.md
    └── ARCHITECTURE.md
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

### OpenCV.js integration (planned for Phase 2)

Scientific algorithms (fissure detection, skeletonisation, ridge/side classification) will be implemented using **OpenCV.js**, loaded as a local asset — not via CDN. The integration plan is documented in `src/algorithms/index.js`.

---

## Credits

**Original Python application:** László Zoltán  
Eötvös Loránd University, Department of Plant Systematics, Ecology and Theoretical Biology  
Contact: laszlo.zoltan@ttk.elte.hu
