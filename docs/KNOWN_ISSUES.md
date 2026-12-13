# Known Issues Preserved from Python v37

**Reference:** `microquadrat_analyzer - ridge detection_v37.py`  
**Scope:** Phase 3 — Step 1 & Step 2 Browser Port  

Per the strict Python v37 compatibility requirement, the following potentially problematic behaviors identified in the original Python v37 source code were **deliberately preserved** in the browser implementation and are documented here without modification.

---

## 1. Depth Record `rec_id` Collision After Deletion
- **Python reference:** `microquadrat_analyzer - ridge detection_v37.py`, lines `1600`, `1972`, `1986` (`handle_add_depth_click`, `_cancel_fissure_depth`)
- **Browser location:** `src/main.js` (`_handleCanvasLeftClick`)
- **Behavior:** New depth records are assigned `rec_id = fissure_depth_records.length + 1`. If an earlier record (e.g. `#1` of `[#1, #2]`) is deleted via right-click cancellation, the remaining record keeps `id = 2`, and the next added depth record is also assigned `id = 2`. Consequently, `fissure_depths[2]` overwrites the surviving record's entry in the `fissure_depths` dictionary.
- **Impact:** `Mean depth` and `Depth/Width ratio (D/W)` (which read `fissure_depths`) lose the overwritten entry, while `fissure_depth_records` (used by `recalculate_3d_side_geometry`) retains both records with duplicate `id = 2`.

## 2. Overlapping Depth Sub-Segments Counted Multiple Times in 3D Side Area
- **Python reference:** `microquadrat_analyzer - ridge detection_v37.py`, lines `2024–2035` (`recalculate_3d_side_geometry`)
- **Browser location:** `src/algorithms/ecologicalIndices.js` (`recalculate3dSideGeometry`)
- **Behavior:** Each depth record extracts a `<= 2 cm` sub-segment along the fissure spine. When multiple depth measurements are clicked within 2 cm of each other on the same spine, their `length_cm` values are summed independently into `total_3d_area` and subtracted globally from `total_spine_length_cm` (`unmeasured_len_cm = max(0.0, total_spine_length_cm - total_measured_len_cm)`).
- **Impact:** Overlapping sub-segments are counted more than once in the 3D hypotenuse expansion, and global subtraction can reduce `unmeasured_len_cm` for unrelated unmeasured fissures.

## 3. Directional vs. Axial Circular Standard Deviation for Orientation Vector (`σ`)
- **Python reference:** `microquadrat_analyzer - ridge detection_v37.py`, lines `3313–3322` (`compute_ecological_indices`)
- **Browser location:** `src/algorithms/ecologicalIndices.js` (`computeEcologicalIndices`)
- **Behavior:** `orientation_deg` is an undirected axial angle in `[0°, 180°]` (from 2D PCA). `compute_ecological_indices` computes `mean(sin(θ))` and `mean(cos(θ))` directly on `θ` rather than doubling the angle (`2θ`).
- **Impact:** Nearly parallel fissures oriented at e.g. `1°` and `179°` are treated as nearly opposite directions, producing a small resultant length `R` and a large circular standard deviation `σ`.

## 4. Empty-String Fallback Behavior for `Sample_ID`
- **Python reference:** `microquadrat_analyzer - ridge detection_v37.py`, lines `812`, `3398`, `3423`
- **Browser location:** `src/state/AppState.js` (`metadata.id = ''`)
- **Behavior:** `metadata.id` is initialized to `""` (empty string) rather than `undefined`/`null`. In Python CSV export, `meta.get("ID", img_name)` evaluates to `""` whenever the user has not entered a custom ID.
- **Note:** CSV export is excluded from this Step 1 & Step 2 task (scheduled for a later step), and `metadata.id` initialization to `""` is preserved in `AppState.js`.

## 5. `ridge_skeleton` & `show_ridge_spine_var` Session-Save Inconsistencies
- **Python reference:** `microquadrat_analyzer - ridge detection_v37.py`, lines `3525–3573`, `3639–3648`
- **Behavior:** In Python `.bark` session archives, `ridge_skeleton.png` is not saved (re-rasterized from `ridge_spine_pts` on load), and `show_ridge_spine_var` is omitted from `session.json`.
- **Note:** `.bark` session save/load is excluded from this Step 1 & Step 2 task (scheduled for a later step); documented here for completeness.
