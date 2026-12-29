# Changelog

## Browser edition 1.0

- Open any of the five pattern photographs from GitHub to load it at 10 cm and run 4/b. The detector groups textured marks, traces long transverse features and searches for repeated colour differences. Statistics, CSVs and saved sessions record the method.
- See provisional measurements immediately. Review, manual marking and advanced settings are optional. Row guides start off.
- Try the guided Pattern analysis demo on MCS 26 (3).jpg. The rectification demo leaves space beside the 0 and 100 mm marks.
- Choose 4/a. Fissure analysis, 4/b. Pattern analysis or both for a calibrated image. Pattern analysis runs independently of the fissure settings.
- Mark centres or trace outlines by hand. Search for candidate features by target, contrast and length, review the overlay and use accepted and rejected examples to refine the search.
- Inspect counts, projected cover, shape, orientation, spacing and transverse bands. Export the pattern summary and object records to separate CSVs, and keep both analyses in the same `.bark` session.
- Take a photo in a live camera preview, review it and retake it if needed. The phone’s camera app is also available as a fallback.
- The longer precision arrow keeps the tip visible above your thumb. The rectification and fissure demos let you practise aiming and lifting to select.
- Phone tabs now follow the order Workflow → Image → Results. Swipe left across a slider to open Image without changing its value.
- Tap or drag right to adjust a slider. Hold the knob briefly to start dragging in either direction.
- Start any of the three guided demos from the welcome screen. Rectification uses the reference scales on the blue bands in `demo/for_rectification.jpg`. Fissure analysis uses a different sample, `demo/for_analysis.png`, already rectified to a width of 10 cm. All three include swipe practice on phones.
- The rectification demo now uses 101 marks per scale, one per millimetre from 0 through 100. Load mm marks restores the checked positions. Select marks 40 and 50 (4 cm and 5 cm) to calibrate ten intervals over 1 cm.
- Four supplier labels were removed from the scales in the demo JPEG, outside the measured markings and bark sample.
- Open from GitHub still starts in `test_images`. Go up one level to browse `demo` and open either practice photo. The analysis PNG opens with its 10 cm scale.
- Use larger controls and text in the mobile layout. Bug Report opens an email draft and offers a separate session download for manual attachment.
- The English and Hungarian interfaces, demos and guides now use consistent terms for reference scales, graduation marks, fissure bottoms and ridge tops.
- The CSV heading for the shared length threshold is now `Min_Line_Length_cm`. CSV merge accepts the previous heading. Existing .bark sessions retain their original segmentation provenance.
- Fissure calculations and the 70-column fissure CSV format are unchanged.

## Earlier development milestones

### v53 network measurements

- Link colour detections in four directions, preserve centreline pixels during smoothing and compensate for lateral shading in Dark and Mixed runs.
- Measure widths along fissure bottoms and ridge tops and report axial dispersion, fissure pattern, edge density, branching intensity and enclosed ridges. Recompute covered length, volume and rugosity when readings change.
- Show a single ecological section, distinguish valid zero detections from flagged results and export 70 CSV fields. Reopen older geometry with its source version and retain excluded readings for review.

### v50 fissure bottoms and ridge tops

- The analyzer follows the center lines of fissures and ridges. A branch meeting another line forms a V. Two nearby junctions can form an X. By default the pair counts once as an X and does not also count as two Vs.
- V_Index and X_Index now total fissures plus ridges. Four new CSV columns identify each contribution: V_Index_Fissure, X_Index_Fissure, V_Index_Ridge and X_Index_Ridge. Use the same analysis version when comparing samples.
- Inspect junctions by hovering or showing the V / X overlay. Save a labeled PNG, reopen the records in a .bark session, or run one set of settings on a folder of pre-rectified pictures.
