# Changelog

## Browser edition 1.0

- **Load test images** lists only bundled photographs and sessions. Choose a sample by species and DBH. Rectified samples load at 10 cm wide. Start the analysis when ready.
- **Reddish-brown** and **Mixed** now check for continuous warm grooves in combined bark. Saved sessions keep their measurements when the retired tone is mapped to Reddish-brown.
- The 4/a demo guides Side analysis. The 4/b demo highlights Patch inspector, whose notes now appear above the scale frame.
- Run 4/b on the whole microquadrat or restrict it to the ridges or fissures classified in 4/a. The analysed area overlay shows the pixels used for density and cover.
- Review detected features with the patch inspector active. Add missing centres or outlines during review and toggle added features separately.
- Switch between the 4/a and 4/b overlays and compare grouped statistics. Export one CSV row per sample with all available analyses. Save a `.bark` session to retain individual records and review decisions.
- Batch processing supports 4/a, 4/b and combined runs. A combined run can use the ridges identified separately in each photo.
- Pattern measurements are included in the .bark file alongside editable records. Previously saved files are remeasured when reopened.
- Statistics use plain rows, with 4/b first for ridge surveys. Open Help for control descriptions. The pattern demo uses a real photograph.
- Try the guided Pattern analysis demo on the bundled Prunus avium photo. The rectification demo leaves space beside the 0 and 100 mm marks.
- Take a photo in a live camera preview, review it and retake it if needed. The phone’s camera app is also available as a fallback.
- The longer precision arrow keeps the tip visible above your thumb. The rectification and fissure demos let you practise aiming and lifting to select.
- Phone tabs now follow the order Workflow → Image → Results. Swipe left across a slider to open Image without changing its value.
- Tap or drag right to adjust a slider. Hold the knob briefly to start dragging in either direction.
- Start any of the three guided demos from the welcome screen. Rectification uses the reference scales on the blue bands in `demo/for_rectification.jpg`. Fissure analysis uses a different sample, `demo/for_analysis.png`, already rectified to a width of 10 cm. All three include swipe practice on phones.
- The rectification demo now uses 101 marks per scale, one per millimetre from 0 through 100. Load mm marks restores the checked positions. Select marks 40 and 50 (4 cm and 5 cm) to calibrate ten intervals over 1 cm.
- Four supplier labels were removed from the scales in the demo JPEG, outside the measured markings and bark sample.
- Use larger controls and text in the mobile layout. Bug Report opens an email draft and offers a separate session download for manual attachment.
- The English and Hungarian interfaces, demos and guides now use consistent terms for reference scales, graduation marks, fissure bottoms and ridge tops.
- The CSV heading for the shared length threshold is now `Min_Line_Length_cm`. CSV merge accepts the previous heading. Existing .bark sessions retain their original segmentation provenance.
- Fissure-only CSVs contain 67 fields. CSV merge also accepts earlier 70-column files.

## Earlier development milestones

### v53 network measurements

- Link colour detections in four directions, preserve centreline pixels during smoothing and compensate for lateral shading in Dark and Mixed runs.
- Measure widths along fissure bottoms and ridge tops and report axial dispersion, fissure pattern, edge density, branching intensity and enclosed ridges. Recompute covered length, volume and rugosity when readings change.
- Show a single ecological section, distinguish valid zero detections from flagged results and export 70 CSV fields. Reopen older geometry with its source version and retain excluded readings for review.

### v50 fissure bottoms and ridge tops

- The analyzer follows the center lines of fissures and ridges. A branch meeting another line forms a V. Two nearby junctions can form an X. By default the pair counts once as an X and does not also count as two Vs.
- V_Index and X_Index now total fissures plus ridges. Four new CSV columns identify each contribution: V_Index_Fissure, X_Index_Fissure, V_Index_Ridge and X_Index_Ridge. Use the same analysis version when comparing samples.
- Inspect junctions by hovering or showing the V / X overlay. Save a labeled PNG, reopen the records in a .bark session, or run one set of settings on a folder of pre-rectified pictures.
