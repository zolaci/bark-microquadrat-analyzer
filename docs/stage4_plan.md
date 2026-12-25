# Stage 4 plan

Work on main with the Python v50 application as a read-only reference.

1. Extend the golden harness for E–H, check Python X counts and run the existing pipeline comparisons.
2. Add pure V/X commands and tests. Wire index.html, src/ui/panels.js, src/image/CanvasView.js and src/main.js for an independent checkbox, nearest-point hover and clean PNG rendering. Check src/state/AppState.js resets.
3. Add a sequential batch controller and browser file adapters. Reuse the src/main.js image load, worker and export paths, update the panel controls and exercise stop, resume, failures and ZIP output.
4. Add a Node comparison CLI and smoke tests, time synthetic runs, update src/i18n/en.js and hu.js, src/ui/modals.js, README and changelog. Document parity, limitations and browser checks. Run npm test and build outside tracked dist.
