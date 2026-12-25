# Changelog

## v53 network measurements

- Link colour detections in four directions, reserve spine pixels during smoothing and compensate for lateral shading in Dark and Mixed runs.
- Measure widths along spines and report axial dispersion, fissure pattern, edge density, branching intensity and enclosed ridges. Recompute covered length, volume and rugosity when readings change.
- Show a single ecological section, distinguish valid zero detections from flagged results and export 70 CSV fields. Reopen older geometry with its source version and retain excluded readings for review.

## v50 spine logic

- The analyzer follows the center lines of fissures and ridges. A branch meeting another line forms a V. Two nearby junctions can form an X. By default the pair counts once as an X and does not also count as two Vs.
- V_Index and X_Index now total fissures plus ridges. Four new CSV columns identify each contribution: V_Index_Fissure, X_Index_Fissure, V_Index_Ridge and X_Index_Ridge. Use the same analysis version when comparing samples.
- Inspect junctions by hovering or showing the V / X overlay. Save a labeled PNG, reopen the records in a .bark session, or run one set of settings on a folder of pre-rectified pictures.
