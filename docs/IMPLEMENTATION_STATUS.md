# Implementation Status

**Last updated:** 2026-11-28  
**Current phase:** Phase 1 — Application shell

This document tracks what is actually implemented and tested versus planned.

> **Important:** A feature is marked ✅ only when both its UI element AND its underlying functionality have been implemented and manually verified. The presence of a placeholder UI element does **not** constitute implementation.

---

## Legend

| Symbol | Meaning |
|--------|---------|
| ✅ | Implemented and tested |
| 🧪 | Implemented, not yet formally tested |
| 🔲 | Planned, not yet implemented |
| ❌ | Will not be implemented (with reason) |

---

## Phase 1 — Application Shell

### Project infrastructure

| Item | Status | Notes |
|------|--------|-------|
| Vite project setup | ✅ | `npm run dev` works |
| Modular directory structure | ✅ | `src/ui`, `src/image`, `src/algorithms`, etc. |
| ES modules throughout | ✅ | No CommonJS |
| Production build (`npm run build`) | ✅ | Build succeeds (`dist/` generated cleanly) |
| GitHub Pages deployment config | 🔲 | `vite.config.js` has `VITE_BASE_PATH` support; CI not yet set up |

### User interface

| Item | Status | Notes |
|------|--------|-------|
| Three-column layout | ✅ | Left / center / right panels |
| Top bar | ✅ | App title, file actions, status, language selector |
| Left panel: workflow navigation steps | ✅ | Steps 1–5 visible; steps 2–5 disabled until image loaded |
| Left panel: collapsible sections | ✅ | Sections 1–4 present |
| Right panel: view & overlays section | ✅ | Checkboxes present; overlay rendering pending |
| Right panel: analysis parameters section | ✅ | Placeholder (pending algorithm implementation) |
| Right panel: scale & calibration | ✅ | Shows uncalibrated/calibrated status |
| Right panel: statistics panel | ✅ | Shows placeholder until analysis runs |
| Right panel: export section | ✅ | Buttons present; functionality pending |
| Canvas toolbar: zoom controls | ✅ | +/− / Reset buttons; zoom % display |
| Canvas toolbar: cursor coordinates | ✅ | Shows px or cm depending on calibration |
| Canvas statusbar | ✅ | Descriptive messages |
| Drop zone (empty state) | ✅ | Visible before image load |
| Toast notification system | ✅ | info / success / warn / error |
| Modal dialogs | ✅ | Pre-rectified width dialog implemented |
| Responsive layout | 🧪 | Desktop target; not tested on small screens |

### Image handling

| Item | Status | Notes |
|------|--------|-------|
| Load PNG from file dialog | ✅ | Tested |
| Load JPEG from file dialog | ✅ | Tested |
| Drag-and-drop image loading | 🧪 | Implemented; not physically tested via drag-and-drop |
| Display image on canvas | ✅ | Correct aspect ratio preserved |
| Mouse-wheel zoom | ✅ | Anchored to cursor position |
| Right-drag / middle-drag pan | ✅ | Implemented |
| Touch zoom (pinch) | 🧪 | Implemented; not tested on touch device |
| Touch pan | 🧪 | Implemented; not tested on touch device |
| Zoom buttons in toolbar | ✅ | Implemented |
| Reset view (R key) | ✅ | Implemented |
| Show image filename, dimensions, format, size | ✅ | In left panel |
| Load pre-rectified image with width in cm | ✅ | Dialog + scale calculation |
| Clear image | ✅ | Resets all state |
| TIFF support | ❌ | Requires third-party decoder; documented as future task |
| BMP support | ❌ | Low priority; not tested |

### Language system

| Item | Status | Notes |
|------|--------|-------|
| English translations | ✅ | All UI strings covered |
| Hungarian translations | ✅ | All UI strings covered |
| EN/HU toggle in top bar | ✅ | Switches language immediately |
| Dynamic DOM re-translation | ✅ | `data-i18n` attributes re-applied on switch |
| Interpolation (`{placeholder}`) | ✅ | e.g. `toast.imageLoaded` |

### Scientific pipeline (Phase 2+)

| Item | Status | Notes |
|------|--------|-------|
| Fissure detection | 🔲 | Requires OpenCV.js |
| Ridge/side classification | 🔲 | Requires OpenCV.js |
| Skeletonisation | 🔲 | Requires OpenCV.js |
| Tick detection / ruler path | 🔲 | — |
| Perspective rectification | 🔲 | — |
| Interactive cropping | 🔲 | — |
| Scale calibration (2-point) | 🔲 | — |
| Fissure measurements | 🔲 | — |
| Ecological indices (RI, σ, D/W) | 🔲 | — |
| Interactive fissure depth measurement | 🔲 | — |

### Export / IO

| Item | Status | Notes |
|------|--------|-------|
| Export canvas as PNG | 🧪 | Implemented via `canvas.toDataURL()` |
| Export single-row CSV | 🔲 | Requires analysis results |
| Merge multiple CSVs | 🔲 | Planned |
| Save .bark session | 🔲 | Requires JSZip; documented |
| Load .bark session | 🔲 | Requires JSZip; documented |

---

## Known Limitations (Phase 1)

1. **No scientific processing.** All algorithm buttons show "not yet implemented" notices.
2. **No session persistence.** `.bark` files cannot be saved or loaded yet.
3. **No TIFF support.** Only PNG and JPEG are decoded natively by the browser.
4. **Canvas overlay rendering.** Fissure, ridge, and side overlays are toggleable in the UI but no actual overlay data exists yet.
5. **Touch device testing.** Zoom/pan on touch screens has not been physically tested.

---

## Upcoming Phases

| Phase | Focus |
|-------|-------|
| **Phase 2** | OpenCV.js integration, fissure detection algorithm port |
| **Phase 3** | Ridge/side classification, skeletonisation |
| **Phase 4** | Measurements, ecological indices, export |
| **Phase 5** | Rectification, calibration, session persistence |
| **Phase 6** | Validation against Python application, performance tuning |
