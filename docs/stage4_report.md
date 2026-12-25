# Stage 4 report

Implemented W7b, W9, W10 and W11 on main. The Python applications and JS scientific building blocks are unchanged. The production build passed using the separate Linux Vite installation and a temporary output directory. The checked-in Windows dependencies and dist remain unchanged.

## W7b — pipeline parity

All cases use 300 × 200 pixels, 30 px/cm and Reddish-brown. A–D use the Stage 3 image. The test discovers JSONs in tests/golden_pipeline. Side-enabled tests inject the Python pre-island masks. All six counts matched exactly, as did record counts, IDs, kinds, classes and labels. Point errors were at most 0.5 px, spine errors at most 1 px, patch length differences at most 1%, and all three mask Jaccards at least 0.999.

| Case | Geometry or setting | V total | X total | Result |
|---|---|---:|---:|---|
| A | Sides off | 8 | 0 | Pass |
| B | Sides on | 5 | 0 | Pass |
| C | B without border smoothing | 5 | 0 | Pass |
| D | A without frame exit minimum | 4 | 0 | Pass |
| E | Fissure H, sides off | 1 | 1 | Pass |
| F | Fissure +, sides off | 1 | 1 | Pass |
| G | Bright ridge X, sides on | 0 | 1 | Pass |
| H | E with SPINE_V_EXCLUDES_X false | 3 | 1 | Pass |

For E and H, draw 5 px lines at x=140 and 153 from y=10 to 190, joined at y=100. F uses the same thickness and vertical extent at x=150, crossed from x=115 to 185 at y=100. G uses full-height 10 px fissures at x=65 and 235. Its 14 px diagonals join (105,20) to (195,180) and (195,20) to (105,180). Background, fissure and bright ridge BGR values are (90,100,102), (35,65,135) and (160,170,172). E/F/H have one fissure X and one ridge V. H also counts both fissure Vs. G has one ridge X.

## W9 and W10

V/X commands in js/overlay/vx_overlay.js draw in CSS pixels. The switch starts off and stays independent of the five Python toggle-all layers. The nearest point strictly under 20 screen pixels wins, including when the switch is off. Hover is suppressed in DRAW_POLYLINE, CROP_DRAG, EDIT_POINTS and ADD_DEPTH. PNG rendering ignores transient V/X hover, truncates arm coordinates and rounds point coordinates half to even.

The folder controller processes one pre-rectified picture at a time. Width is shared, scale is pixel width divided by that width in cm. Stop waits for the current save. Continue picks up changed settings. Only pairs with both files count as existing. Failures count toward progress and the summary lists up to 15 reasons. Loading another image or session while paused asks before abandoning the queue. Each iteration releases the active image, URL and overlay caches, drops references to results and uses the existing worker's OpenCV cleanup. ZIP mode retains completed output files until download.

| Check | Result |
|---|---|
| Repository tests, including v37 fallback | 141 passed, 0 failed, 0 skipped |
| Nearest point and strict boundary at two zooms, labels, strokes, draw order, PNG and resets | Pass |
| Sort, duplicates, skip, overwrite, tone gate, stop, resume, read and write failures | Pass |
| Shared analysis spy, synthetic single/batch CSV, metrics and records, ZIP entries and stream abort | Pass |
| Chromium pre-rectified H, hover with overlay off, PNG off/on | Pass. Export changed from zero V/X color pixels to 314 yellow and 414 cyan |
| Chromium fallback, three images | Pass. Paused after one, continued, downloaded one ZIP with six files |
| Chromium directory handles, ten images | Pass. Saved ten pairs, skipped all existing, then overwrote ten. Used browser-private storage substituted for the native picker |
| CLI and smoke comparison B/E/F/G | Pass. 152 CSV fields matched, all eight mask Jaccards were 1, all spine counts matched |
| Real photographs and native OS permission dialog | Unverified |

## W11 — validation and timing

No real photograph/session pairs were available in test_images, samples, data or elsewhere in the checkout. The only pre-existing .bark was synthetic. [Comparison tables](validation_2026-12-25.md) and [CSV](validation_2026-12-25.csv) use generated B/E/F/G inputs and run the entire pipeline without injection. The Stage 3 sample disabled Python 3D recalculation, causing three apparent differences in area, ratio and rugosity. The new validation export restores the actual Python method, leaving the old fixture intact. The four reference CSVs in tests/validation are from that export.

The CLI prefers image.png inside each session and otherwise decodes the paired picture. It reads stored settings and metadata, including measured depths. Each spine is one polyline. Total length sums Euclidean segment lengths for both classes and divides by current_pxcm. Relative difference is absolute error divided by the absolute Python value. A nonzero change from zero has no finite percentage. Small differences can arise from K-means and OpenCV versions. V/X changes above one, Jaccard below 0.95 and total length changes above 2% are unexpected. Other differences above 1% and text changes require review. Missing or corrupt inputs produce error rows and a nonzero exit.

On this Linux instance with Node 24 and OpenCV.js 4.12, full comparisons took B 0.346 s (cold), E 0.092 s, F 0.068 s and G 0.092 s, excluding file I/O. For the larger test, nearest-neighbor resampling of B to 2000 × 1500 with 200 px/cm and sides on took **14.44 s** for five fissures, or **15.13 s** under Node CPU profiling. The three hottest named operations by sampled stacks were OpenCV morphologyEx (8,568 of 14,018 samples), kmeans (1,462), and topAreaMask (681). The two hottest individual WASM functions were 4497 and 4472 in morphologyEx, followed by 2056 in kmeans. No optimization was attempted because changes to those operations could affect parity. No real-image timing is available.

## Changed existing src files

| Path under src | Reason |
|---|---|
| main.js | Connect the shared analysis adapter, batch controls and load guards, redraw V/X and export a clean PNG. |
| image/CanvasView.js | Hit-test and draw V/X above the spines and clear hover on leave. |
| state/AppState.js | Initialize batch status and clear hover on analysis reset. |
| ui/panels.js | Bind the overlay and synchronize the action button with batch progress and tone. |
| ui/modals.js | Correct the About version. |
| i18n/en.js | Add English batch and overlay messages and update Help. |
| i18n/hu.js | Add Hungarian batch and overlay messages and update Help. |

New src modules are algorithms/analyzePicture.js for shared parameter and result handling, io/batch.js for the queue and output sinks, and ui/batch.js for picking files, locking controls and reporting results. The pre-rectified picker now has a separate input because the raw change listener also ran on the old shared input and could prompt twice when leaving a paused batch.

## Assumptions and differences from Python

- ADD_DEPTH is the web point-entry mode. Canvas fonts and antialiasing can differ from Tk and OpenCV. Hungarian hover text translates the class while persisted labels and short F/R codes stay compatible.
- Folder access depends on browser permissions. The existing-results prompt uses 1 for overwrite and 2 for skip, plus Cancel. Each writable commits separately on close in place of Python's .part rename. A CSV failure can leave a complete .bark. The two files do not form an atomic pair.
- Without folder access, no existing-file check is possible. A single ZIP is downloaded at completion. Leaving while paused discards unsaved ZIP contents. Duplicate stems can replace earlier entries after confirmation.
- The web app releases the last image after saving, including at pause. The browser's worker stays initialized. Python sessions lacking spine_settings use v50 defaults. The synthetic CLI pairs use those defaults. Nondefault C, D and H settings are exercised in the golden tests.
- No new browser dependency or runtime network service is required. ImageMagick is only used by the Node CLI. The npm smoke tests use golden RGBA and masks directly.

## Reproduction

Run in the repository root with Node and npm. Python fixture generation needs NumPy and OpenCV (tested with Python 3.12 and opencv-python-headless 5.0.0.93). Use a fresh output folder. The normal harness command regenerates A–H and the Stage 3 sample. The validation option writes separate picture/session/CSV triples.

```sh
npm test
node --test tests/v50_stage3.test.js tests/v50_overlay.test.js tests/v50_batch.test.js tests/v50_validation.test.js
python -B tools/make_golden_pipeline.py
python -B tools/make_golden_pipeline.py --validation-dir /tmp/bark-pairs
node tools/compare_with_python.mjs /tmp/bark-pairs
node tools/compare_with_python.mjs /path/to/real-pairs
```

The CLI writes dated reports in docs and reuses the same names on the same UTC day. Preserve earlier reports before rerunning.

## Manual browser checklist

1. Load case_e.png as pre-rectified at 10 cm. Select Reddish-brown, leave sides off and run. Check the fissure X and ridge V in statistics.
2. With V/X off, hover near a junction. Zoom and repeat. Check the thicker stroke and tooltip disappear outside 20 screen pixels, on leave and during editing.
3. Enable V / X spine segments. Inspect white outlines, yellow V and cyan X labels. Toggle all twice. V/X should remain enabled. Save PNG with the switch on and off and inspect the labels and absence of hover notes.
4. Clear results, open a saved .bark and check restored records. Switch English/Hungarian and open Help and About.
5. Put three pre-rectified pictures in a writable folder. Grant access, enter 10 cm, check preview and disabled Run until tone selection. Start, stop during a picture and confirm other controls are locked. Decline leaving the paused batch, continue and check all six outputs.
6. Reopen the folder, exercise skip, overwrite and cancel. Try a duplicate stem and an unreadable image. Check the warning and failure summary.
7. In a browser without directory picking, select three pictures. Resume after a stop and inspect the single ZIP and its CSV headers. Compare one reopened result with a single run.
