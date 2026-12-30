# Bark Microquadrat Analyzer — Browser Edition

**Browser edition · Version 1.0**

[User manual](docs/en/manual.md) · [Technical guide](docs/en/methodology.md) · [Kézikönyv](docs/hu/manual.md) · [Módszertan](docs/hu/methodology.md) · [Verification results](docs/reliability.md)

Use one calibrated photograph for **4/a. Fissure analysis** (fissures, ridges and sides), **4/b. Pattern analysis** (individual features such as lenticels and knobs), or both. Each analysis can run independently. Save one `.bark` session to resume work on the same image and scale.

## Guided demos and samples

Choose **Agree and start a guided demo** on the welcome screen or use the **play icon** in the header. Each tour uses a different bark photograph.

- **Rectification** opens [for_rectification.jpg](demo/for_rectification.jpg). Trace the highlighted positions on each blue band. Keep one mark per millimetre, including 0 and 100, for 101 marks per scale. **Load mm marks** restores an editable reference set. Calibrate each scale with marks 40 and 50 (4 cm and 5 cm). Confirm 1 cm for the ten intervals between them. Rectify the photo and choose **Crop by margins** to remove the bands.
- **Fissure analysis** opens [for_analysis.png](demo/for_analysis.png), a rectified sample 10 cm wide. Choose **Mixed** for the dark and reddish-brown fissures, keep the three default slider values, enable **Side analysis** and explore patch measurements and statistics.
- **Pattern analysis** opens [for_pattern_analysis.jpg](demo/for_pattern_analysis.jpg). Run 4/b, inspect the yellow outlines of the long horizontal marks, open **Patch inspector** to review individual features and compare density with projected cover.
- **Combined analysis** opens [for_combined_analysis.jpg](demo/for_combined_analysis.jpg), a separate 10 cm copy of the *Betula pendula* example. Use **Reddish-brown** with **Side analysis** in 4/a. In 4/b select **Ridges only** and **Transverse lenticels**. The density denominator is the projected ridge area. Export both results in a single CSV row.

All four tours teach swipe navigation on phones and end with exports and a reminder about free samples under **Load test images**. Close with **×** at any time to return to your original workspace.

For your own field photo, use **Trace first scale**, edit the graduation marks and calibrate a known interval. Prefer two reference scales. If only one is usable, it must be flexible, horizontal and follow the curvature of the trunk. Choose **Rectify with one scale…**, select the side containing bark, then crop. This approximation straightens the marked edge and assumes constant perpendicular scale. It cannot correct perspective away from the reference. Statistics and .bark sessions retain a precision warning. A single-scale CSV adds a **Rectification** column with the selected side.

Four supplier labels were removed from the reference scales in the demo JPEG. All four were outside the measured markings and the bark sample.

Choose **Load test images** for the bundled examples. The picker groups the photos by workflow and shows species and diameter at breast height (DBH). Only files directly inside `test_images/` are included. Use the filename suffixes `_rectification`, `_fissure`, `_pattern` and `_fissure+pattern` to assign groups at build time. Field photographs require calibration. The other three groups open at 10 cm wide and wait for the user to run the analysis.

Choose **Load .bark file...** for a saved session. Sessions keep their saved calibration. Hover over a marked interval to read its depth. In Patch inspector, hover to highlight a component and click to measure it. The magnifiers step in and out. Press Z for rectangle zoom.

## Phone controls

On a phone, choose **Workflow → Image loading → Take photo**. Allow camera access, frame both reference scales and tap **Capture photo**. Check the focus and choose **Retake** or **Use photo**. The picture opens locally, ready for calibration. If the live preview is unavailable, choose **Use phone camera app** or select a picture from the gallery with **Load image**.

Swipe left to move through **Workflow → Image → Results** and right to go back. Loading a photo opens **Image**. Swipe right on the fitted photo for **Workflow** or left for **Results**. Status and progress stay at the bottom of every page. Scroll below the photo to use **View & Overlays** and **System & Processing** together. In landscape the controls sit beside the image.

Swipe left across a slider in **Workflow** to open **Image** without changing the setting. To adjust it, tap the desired position or start dragging right and then move either way. Hold the slider knob briefly to drag left from the start.

Tap the **arrow icon** in the header to turn on precision aiming. Touch below the target so the long arrow extends above your thumb. Slide the ring at the tip into place and lift to select. Move two fingers together to pan during rectification. A second finger cancels the pending selection. Tap the icon again to return to direct taps and one-finger panning. The rectification and fissure demos let you practise. Open **… → User manual** for the full manual.

## Language and file handling

The app opens in Hungarian when the browser reports Hungarian as a preferred language or regional locale. The welcome dialog offers a language switch. Review the privacy and citation notice on startup. The **bug icon** opens the default email client. On phones it is in the **…** menu. With an image open, the analyzer also offers a .bark download. Check the image, notes and measurements before attaching the file yourself.

Local inputs include HEIC/HEIF, AVIF, WebP, GIF and JFIF alongside PNG, JPEG, BMP and TIFF. The optional [heic-to decoder](https://github.com/hoppergee/heic-to) loads on demand. See the [decoder license](public/licenses/heic-to.txt).

## 4/a. Fissure analysis

Measure fissure and ridge networks locally in a Web Worker. The numerical reference is `microquadrat_analyzer_ridge_detection_v53.py`. See [v53 verification and screenshots](docs/v53.md) for the comparison with Python and remaining checks.

- Load and calibrate a picture, select its fissure tone and run analysis. Hover near a junction or enable **V / X segments** for yellow V and cyan X labels on screen and in PNG exports.
- Review **Ecological Indices** in the fissure statistics. Orientation vector (σ) measures axial angular spread in degrees. Add depths in millimetres near fissure bottoms. Overlapping intervals count once toward coverage and volume. Rugosity requires mapped sides and a valid depth.
- The UTF-8 fissure-only CSV contains 67 fields. Minimum line length (`Min_Line_Length_cm`) applies to both fissure bottoms and ridge tops. CSV merger recognizes the earlier column heading. A valid zero detection has zero fissure cover. Quality flags leave measurement fields blank. Unanalysed images can be saved as sessions.
- Opening a legacy session recalculates measurements from its stored masks, fissure bottoms and ridge tops. Verify inherited North aspects. Save a copy before rerunning detection, which replaces segmentation and clears readings after confirmation.
- For pre-rectified images with the same physical width, choose **Open folder for batch analysis**, enter the width in cm and choose **4/a**, **4/b** or **4/a + 4/b**. Set a fissure tone for modes that use 4/a. For combined batches, choose **Microquadrat**, **Ridges only** or **Fissures only**. Each picture uses its own classification and starts with no reviewed examples. Each successful picture produces a .bark session and one CSV row. Stop finishes the current picture. Continue uses the current settings for the remaining pictures. With write access, outputs go beside the originals. Use unique file names even before the extension. A .bark.pending file flags an interrupted pair. Confirm replacement only after checking earlier results. Without folder access, save each ZIP download and choose Continue when the batch pauses.

New fissure classifications use revision `1.0-r7`, recorded in `Segmentation_Version` and the session method details. **Reddish-brown** and **Mixed** check for persistent warm bands on upright trunks. On ordinary warm-banded bark, the optional side test compares local brightness with sustained bright surfaces across the photo. Leave sides off where sloping walls are indistinct. Mixed can also recover short dark grooves. Where these bands are absent, Mixed compares local brightness at two scales and retains strongly red candidates. This limits false fissures on shaded or warm ridges. The check uses pixel colours, direction and physical scale. For combined samples, check the 4/a classification, then open 4/b and verify the proposed area and lenticel target. Earlier sessions retain their measurements when reopened. Reanalysis can change results. Keep the original .bark files and use a consistent revision across a study.

## 4/b. Pattern analysis

Open a rectified photo, check its physical width and go directly to **Pattern analysis**. You can skip fissure tone selection and fissure detection. For a walkthrough, start the **Pattern analysis** demo.

1. Keep **Microquadrat** to measure the entire photograph. To restrict sampling, run 4/a on the same image first and choose **Ridges only** or **Fissures only** in 4/b. Use **Analysed area** to check the sampling region. Density and cover use the selected area.
2. Choose **Run pattern analysis**. The search uses colour, local shading or contrast to propose outlines. Statistics appear immediately. **Advanced settings** are optional. See sections 8 and 9 of the manual for the meaning of each setting.
3. Choose **Review** to inspect and correct the results if needed. Use **Add centre** for a missing count or **Outline** for a footprint and its shape. You can also redraw, split and merge outlines. **Patch inspector** gives details about the feature under the pointer. **Added features** controls the visibility of manual additions.
4. Save the `.bark` session to retain both summaries, individual records, geometry and review decisions. A repeat search keeps reviewed objects and replaces pending proposals.

**Export CSV** writes one row per sample to `*_results.csv`. The available results determine the columns. For 4/b alone the file includes sample metadata and pattern measurements. When both analyses are present, pattern fields follow the fissure measurements. `Pattern_count` includes pending and accepted features within the sampling area. `Pattern_reviewed_count` includes only accepted ones. Check the pending total before comparing trees. The CSV merger matches columns across these formats and leaves unavailable measurements blank.

Outline, direction and arrangement answer separate questions. A diamond-shaped outline alone cannot establish that a feature is a lenticel. Transverse rows within one photograph can show local banding. A complete ring requires views around the trunk. See the [technical guide](docs/en/methodology.md) for formulas, sampling rules and limitations.

## Image limits

The browser accepts up to 25 megapixels per input image and 13 megapixels per analysis or rectified output, with at most 16,384 pixels per edge. Crop or resize larger photographs first and check calibration. The app preserves the submitted resolution. See the technical guide for the processing and archive limits.

### Archived comparison with Python v50

Run `node tools/compare_with_python.mjs /path/to/folder` from the repository root with ImageMagick's `convert` available. This CLI-only decoder is separate from the browser app. Provide one picture, Python .bark and 38-column .csv per stem (for example tree.png, tree.bark and tree.csv). Use unique stems. The tool prefers the session image and takes scale, tone, side analysis, sliders and any recorded line extraction settings from the session. It writes `docs/validation_YYYY-MM-DD.md` and a matching CSV, replacing that day's reports. Inspect unexpected and review rows. See [Stage 4](docs/stage4_report.md) for thresholds and synthetic reproduction.

## Quick Start

### Prerequisites

- [Node.js](https://nodejs.org/) 24 (used for deployment)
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

## Static deployment

Run `npm ci`, `npm test` and `npm run build` with Node 24. Serve the entire contents of `dist/` over HTTPS. The default relative asset paths support hosting under a subpath. Keep the assets alongside the generated index and serve JavaScript with a JavaScript MIME type. The build includes the samples and both guides. Rebuild after adding or replacing photos. The [deployment workflow](.github/workflows/deploy.yml) uses the same production build.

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
│   ├── pattern/               # Pattern detection, review and measurement
│   │
│   ├── algorithms/
│   │   ├── index.js           # Algorithm exports & worker pipeline entry
│   │   ├── opencvLoader.js    # Explicit OpenCV.js WASM initialization wrapper
│   │   ├── cvUtils.js         # Mat/RGBA helpers, 2D PCA, mask-constrained BFS, de-islanding
│   │   ├── segmentation.js    # Tone-specific segmentation (Dark, Reddish-brown, Light, Mixed)
│   │   ├── lineExtraction.js # Fissure bottom and ridge top tracing
│   │   ├── thinning.js        # Zhang-Suen morphological thinning (ximgproc replacement)
│   │   └── fissurePipeline.js # v37/v50 pipeline dispatch
│   │
│   ├── workers/
│   │   ├── analysis.worker.js # Dedicated Web Worker hosting OpenCV.js
│   │   └── workerClient.js    # Main-thread worker lifecycle & job client
│   │
│   ├── io/
│   │   ├── session.js         # .bark session import/export
│   │   └── csv.js             # CSV export/merge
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

Use a current version of Chrome, Edge, Firefox or Safari. The [browser checks](.github/workflows/browser-checks.yml) run the production site in native Firefox, Microsoft Edge and Safari. See [verification](docs/reliability.md) for the test scope and instructions. Browsers without writable directory access use the ZIP download option.

The application does **not** require any browser extensions or plugins.

---

## Privacy

All image processing is performed **locally in your browser**. No images, analysis data, or metadata are ever uploaded to any external server.

---

## Technical Notes

### TIFF support

The bundled UTIF decoder loads TIFF images locally. Batch input supports JPEG, PNG, BMP and TIFF.

### OpenCV.js integration

Fissure analysis and rectification run locally using **`@techstark/opencv-js` (v4.12.0-release.1)** bundled inside a dedicated ES module Web Worker (`src/workers/analysis.worker.js`), with zero external CDN requests. See [docs/Phase2_Implementation_Report.md](docs/Phase2_Implementation_Report.md) for architecture and compatibility details.

### Running unit tests

```bash
npm test
```

Runs `node --test tests/*.test.js` covering PCA, line-in-mask validation, BFS routing, Zhang–Suen thinning, Y/X branch tracing, and end-to-end synthetic fissure pipeline runs.

---

## Credits

**Original Python application:** László Zoltán  
Eötvös Loránd University, Department of Plant Systematics, Ecology and Theoretical Biology  
Contact: laszlo.zoltan@ttk.elte.hu

## Citation and illustrated guide

Zoltán L., Batári B., Szarvas G., Korda M. (2027): Bark Microquadrat Analyzer 1.0.

The [user manual](docs/en/manual.md) and [Hungarian manual](docs/hu/manual.md) illustrate field measurements and bark types with the author's photographs and sketches. The terminology follows [Zoltán & Korda (2025), Forests 16, 1586](https://doi.org/10.3390/f16101586). The publication covers field identification. The software measurements and automated thresholds require separate validation.

### Reproducing the image checks

The 29 rectified photos in `learn_images/` are 10 cm wide and excluded from the web build. The offline checks in `tools/fissure_points.json` specify the workflow and settings per photo. They include difficult examples where a result needs manual review. The app never chooses a classifier from a filename or species.

With ImageMagick’s `identify` and `convert` available, run `node tools/evaluate_fissures.mjs` to reproduce the checks at native resolution. For a subset, pass filename fragments, for example `node tools/evaluate_fissures.mjs 15_CS 8_KTT "szürke nyár"`. A full run can take several minutes.

Coordinates are percentages from the upper left. For 4/a, score exact pixel matches. Only 15_CS_D distinguishes a bright ridge from a darker side in the reference. On other photos, non-fissure includes both. Leave sides off for 8_KTT_D, 14_CS_É and 4_CS_É. For 4/b count one-to-one matches of approximate centres to outlines, allowing a 1 mm gap. An empty centre list requests a visual check only. These points are a partial sample used during development. They cannot establish accuracy, false-positive rates, side boundaries or depths.

The earlier 1.0-r6 calibration treated some shaded sides as ridges and always enabled sides. Its two-class comparison and threshold-fitting command have been retired. Reassess the original photos using the current settings before drawing conclusions.
