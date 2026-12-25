# Changelog

## v50 spine logic

- The analyzer follows the center lines of fissures and ridges. A branch meeting another line forms a V. Two nearby junctions can form an X. By default the pair counts once as an X and does not also count as two Vs.
- V_Index and X_Index now total fissures plus ridges. Four new CSV columns identify each contribution: V_Index_Fissure, X_Index_Fissure, V_Index_Ridge and X_Index_Ridge. Use the same analysis version when comparing samples.
- Inspect junctions by hovering or showing the V / X overlay. Save a labeled PNG, reopen the records in a .bark session, or run one set of settings on a folder of pre-rectified pictures.
