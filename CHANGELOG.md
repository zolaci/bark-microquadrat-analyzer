# Changelog

## Browser edition 1.0

- Take a photo in a live camera preview, review it and retake it if needed. The phone’s camera app is also available as a fallback.
- Toggle the precision arrow on phones, move the tip while holding the image and lift to select. Both guided demos include practice with the arrow.
- Tap a setting or use − and + for a single step. Swipe across settings to change pages without moving a slider.
- Start either guided demo from the welcome screen. Both use the same photograph and include swipe practice on phones. Rectification uses the full-resolution original.
- Use larger controls and text in the mobile layout. Bug Report opens an email draft and offers a separate session download for manual attachment.
- The English and Hungarian interfaces, demos and guides now use consistent terms for reference scales, graduation marks, fissure bottoms and ridge tops.
- The CSV heading for the shared length threshold is now `Min_Line_Length_cm`. CSV merge accepts the previous heading. Existing .bark sessions retain their original segmentation provenance.
- The analysis calculations are unchanged.

## Earlier development milestones

### v53 network measurements

- Link colour detections in four directions, preserve centreline pixels during smoothing and compensate for lateral shading in Dark and Mixed runs.
- Measure widths along fissure bottoms and ridge tops and report axial dispersion, fissure pattern, edge density, branching intensity and enclosed ridges. Recompute covered length, volume and rugosity when readings change.
- Show a single ecological section, distinguish valid zero detections from flagged results and export 70 CSV fields. Reopen older geometry with its source version and retain excluded readings for review.

### v50 fissure bottoms and ridge tops

- The analyzer follows the center lines of fissures and ridges. A branch meeting another line forms a V. Two nearby junctions can form an X. By default the pair counts once as an X and does not also count as two Vs.
- V_Index and X_Index now total fissures plus ridges. Four new CSV columns identify each contribution: V_Index_Fissure, X_Index_Fissure, V_Index_Ridge and X_Index_Ridge. Use the same analysis version when comparing samples.
- Inspect junctions by hovering or showing the V / X overlay. Save a labeled PNG, reopen the records in a .bark session, or run one set of settings on a folder of pre-rectified pictures.
