# Python v50 comparison — 2026-12-25

Small differences from K-means randomness and OpenCV versions are expected. Review other changes. Unexpected results include V or X differing by more than one, mask Jaccard below 0.95, or combined spine length differing by more than 2%. Jaccard is measured against Python (ideal 1). Relative differences with a zero baseline are undefined unless both values are zero.

## case_b.png

Analysis time 0.346 s

Field | Python | Web | Absolute relative difference (%) | Assessment
--- | --- | --- | --- | ---
Sample_ID | SYN01 | SYN01 | n/a | match
Species | Quercus | Quercus | n/a | match
Circumference_cm | 120 | 120 | 0.00000 | match
DBH_cm | 38.2 | 38.2 | 0.00000 | match
Bark_thickness_mm | 15 | 15 | 0.00000 | match
Inner_bark_thickness_mm |  |  | n/a | match
Orientation | North | North | n/a | match
Comment | synthetic | synthetic | n/a | match
ID | case_b | case_b | n/a | match
Image_Name | case_b.png | case_b.png | n/a | match
Scale_px_per_cm | 30.0 | 30 | 0.00000 | match
Image_Area_cm2 | 66.6667 | 66.6667 | 0.00000 | match
Total_Fissures | 5 | 5 | 0.00000 | match
Mean_Fissure_Length_cm | 5.768 | 5.768 | 0.00000 | match
Total_Fissure_Area_cm2 | 9.53 | 9.53 | 0.00000 | match
Fissure_Coverage_pct | 14.295 | 14.295 | 0.00000 | match
Mean_Fissure_Width_cm | 0.222 | 0.222 | 0.00000 | match
Vertical_Orientation_Ratio_pct | 100.0 | 100 | 0.00000 | match
X_Index | 0 | 0 | 0.00000 | match
V_Index | 5 | 5 | 0.00000 | match
Fissure_Count_per_m2 | 750.0 | 750 | 0.00000 | match
V_Index_per_m2 | 750.0 | 750 | 0.00000 | match
X_Index_per_m2 | 0.0 | 0 | 0.00000 | match
V_Index_Fissure | 4 | 4 | 0.00000 | match
X_Index_Fissure | 0 | 0 | 0.00000 | match
V_Index_Ridge | 1 | 1 | 0.00000 | match
X_Index_Ridge | 0 | 0 | 0.00000 | match
Ridge_Area_cm2 | 20.2389 | 20.2389 | 0.00000 | match
Ridge_Coverage_pct | 30.3583 | 30.3583 | 0.00000 | match
Side_Area_cm2 | 36.3967 | 36.3967 | 0.00000 | match
Side_Coverage_pct | 54.595 | 54.595 | 0.00000 | match
Measured_Depths_Count | 0 | 0 | 0.00000 | match
Mean_Fissure_Depth_cm | 0.0 | 0 | 0.00000 | match
Estimated_Side_3D_Area_cm2 | 36.3967 | 36.3967 | 0.00000 | match
Ratio_3D_vs_2D | 1.0 | 1 | 0.00000 | match
Rugosity_Index | 0.8495 | 0.8495 | 0.00000 | match
Fissure_Orientation_Vector_deg | 1.14 | 1.14 | 0.00000 | match
Depth_Width_Ratio |  |  | n/a | match
fissure_Jaccard | 1 | 1 | 0.00000 | match
ridge_Jaccard | 1 | 1 | 0.00000 | match
Spine_Count | 13 | 13 | 0.00000 | match
Spine_Length_cm | 53.200827938827636 | 53.2008278026982 | 0.00000 | within tolerance

## case_e.png

Analysis time 0.092 s

Field | Python | Web | Absolute relative difference (%) | Assessment
--- | --- | --- | --- | ---
Sample_ID | SYN01 | SYN01 | n/a | match
Species | Quercus | Quercus | n/a | match
Circumference_cm | 120 | 120 | 0.00000 | match
DBH_cm | 38.2 | 38.2 | 0.00000 | match
Bark_thickness_mm | 15 | 15 | 0.00000 | match
Inner_bark_thickness_mm |  |  | n/a | match
Orientation | North | North | n/a | match
Comment | synthetic | synthetic | n/a | match
ID | case_e | case_e | n/a | match
Image_Name | case_e.png | case_e.png | n/a | match
Scale_px_per_cm | 30.0 | 30 | 0.00000 | match
Image_Area_cm2 | 66.6667 | 66.6667 | 0.00000 | match
Total_Fissures | 1 | 1 | 0.00000 | match
Mean_Fissure_Length_cm | 12.59 | 12.59 | 0.00000 | match
Total_Fissure_Area_cm2 | 2.91 | 2.91 | 0.00000 | match
Fissure_Coverage_pct | 4.365 | 4.365 | 0.00000 | match
Mean_Fissure_Width_cm | 0.19 | 0.19 | 0.00000 | match
Vertical_Orientation_Ratio_pct | 100.0 | 100 | 0.00000 | match
X_Index | 1 | 1 | 0.00000 | match
V_Index | 1 | 1 | 0.00000 | match
Fissure_Count_per_m2 | 150.0 | 150 | 0.00000 | match
V_Index_per_m2 | 150.0 | 150 | 0.00000 | match
X_Index_per_m2 | 150.0 | 150 | 0.00000 | match
V_Index_Fissure | 0 | 0 | 0.00000 | match
X_Index_Fissure | 1 | 1 | 0.00000 | match
V_Index_Ridge | 1 | 1 | 0.00000 | match
X_Index_Ridge | 0 | 0 | 0.00000 | match
Ridge_Area_cm2 | 63.4 | 63.4 | 0.00000 | match
Ridge_Coverage_pct | 95.1 | 95.1 | 0.00000 | match
Side_Area_cm2 | 0.0 | 0 | 0.00000 | match
Side_Coverage_pct | 0.0 | 0 | 0.00000 | match
Measured_Depths_Count | 0 | 0 | 0.00000 | match
Mean_Fissure_Depth_cm | 0.0 | 0 | 0.00000 | match
Estimated_Side_3D_Area_cm2 | 0.0 | 0 | 0.00000 | match
Ratio_3D_vs_2D | 1.0 | 1 | 0.00000 | match
Rugosity_Index |  |  | n/a | match
Fissure_Orientation_Vector_deg | 0.0 | 0 | 0.00000 | match
Depth_Width_Ratio |  |  | n/a | match
fissure_Jaccard | 1 | 1 | 0.00000 | match
ridge_Jaccard | 1 | 1 | 0.00000 | match
Spine_Count | 5 | 5 | 0.00000 | match
Spine_Length_cm | 31.159849019566558 | 31.15984900913846 | 0.00000 | within tolerance

## case_f.png

Analysis time 0.068 s

Field | Python | Web | Absolute relative difference (%) | Assessment
--- | --- | --- | --- | ---
Sample_ID | SYN01 | SYN01 | n/a | match
Species | Quercus | Quercus | n/a | match
Circumference_cm | 120 | 120 | 0.00000 | match
DBH_cm | 38.2 | 38.2 | 0.00000 | match
Bark_thickness_mm | 15 | 15 | 0.00000 | match
Inner_bark_thickness_mm |  |  | n/a | match
Orientation | North | North | n/a | match
Comment | synthetic | synthetic | n/a | match
ID | case_f | case_f | n/a | match
Image_Name | case_f.png | case_f.png | n/a | match
Scale_px_per_cm | 30.0 | 30 | 0.00000 | match
Image_Area_cm2 | 66.6667 | 66.6667 | 0.00000 | match
Total_Fissures | 1 | 1 | 0.00000 | match
Mean_Fissure_Length_cm | 8.73 | 8.73 | 0.00000 | match
Total_Fissure_Area_cm2 | 1.95 | 1.95 | 0.00000 | match
Fissure_Coverage_pct | 2.925 | 2.925 | 0.00000 | match
Mean_Fissure_Width_cm | 0.17 | 0.17 | 0.00000 | match
Vertical_Orientation_Ratio_pct | 100.0 | 100 | 0.00000 | match
X_Index | 1 | 1 | 0.00000 | match
V_Index | 1 | 1 | 0.00000 | match
Fissure_Count_per_m2 | 150.0 | 150 | 0.00000 | match
V_Index_per_m2 | 150.0 | 150 | 0.00000 | match
X_Index_per_m2 | 150.0 | 150 | 0.00000 | match
V_Index_Fissure | 0 | 0 | 0.00000 | match
X_Index_Fissure | 1 | 1 | 0.00000 | match
V_Index_Ridge | 1 | 1 | 0.00000 | match
X_Index_Ridge | 0 | 0 | 0.00000 | match
Ridge_Area_cm2 | 64.5767 | 64.5767 | 0.00000 | match
Ridge_Coverage_pct | 96.865 | 96.865 | 0.00000 | match
Side_Area_cm2 | 0.0 | 0 | 0.00000 | match
Side_Coverage_pct | 0.0 | 0 | 0.00000 | match
Measured_Depths_Count | 0 | 0 | 0.00000 | match
Mean_Fissure_Depth_cm | 0.0 | 0 | 0.00000 | match
Estimated_Side_3D_Area_cm2 | 0.0 | 0 | 0.00000 | match
Ratio_3D_vs_2D | 1.0 | 1 | 0.00000 | match
Rugosity_Index |  |  | n/a | match
Fissure_Orientation_Vector_deg | 0.0 | 0 | 0.00000 | match
Depth_Width_Ratio |  |  | n/a | match
fissure_Jaccard | 1 | 1 | 0.00000 | match
ridge_Jaccard | 1 | 1 | 0.00000 | match
Spine_Count | 5 | 5 | 0.00000 | match
Spine_Length_cm | 27.245507542997622 | 27.245507542997622 | 0.00000 | match

## case_g.png

Analysis time 0.092 s

Field | Python | Web | Absolute relative difference (%) | Assessment
--- | --- | --- | --- | ---
Sample_ID | SYN01 | SYN01 | n/a | match
Species | Quercus | Quercus | n/a | match
Circumference_cm | 120 | 120 | 0.00000 | match
DBH_cm | 38.2 | 38.2 | 0.00000 | match
Bark_thickness_mm | 15 | 15 | 0.00000 | match
Inner_bark_thickness_mm |  |  | n/a | match
Orientation | North | North | n/a | match
Comment | synthetic | synthetic | n/a | match
ID | case_g | case_g | n/a | match
Image_Name | case_g.png | case_g.png | n/a | match
Scale_px_per_cm | 30.0 | 30 | 0.00000 | match
Image_Area_cm2 | 66.6667 | 66.6667 | 0.00000 | match
Total_Fissures | 2 | 2 | 0.00000 | match
Mean_Fissure_Length_cm | 6.63 | 6.63 | 0.00000 | match
Total_Fissure_Area_cm2 | 31.34 | 31.34 | 0.00000 | match
Fissure_Coverage_pct | 47.01 | 47.01 | 0.00000 | match
Mean_Fissure_Width_cm | 2.365 | 2.365 | 0.00000 | match
Vertical_Orientation_Ratio_pct | 100.0 | 100 | 0.00000 | match
X_Index | 1 | 1 | 0.00000 | match
V_Index | 0 | 0 | 0.00000 | match
Fissure_Count_per_m2 | 300.0 | 300 | 0.00000 | match
V_Index_per_m2 | 0.0 | 0 | 0.00000 | match
X_Index_per_m2 | 150.0 | 150 | 0.00000 | match
V_Index_Fissure | 0 | 0 | 0.00000 | match
X_Index_Fissure | 0 | 0 | 0.00000 | match
V_Index_Ridge | 0 | 0 | 0.00000 | match
X_Index_Ridge | 1 | 1 | 0.00000 | match
Ridge_Area_cm2 | 5.9967 | 5.9967 | 0.00000 | match
Ridge_Coverage_pct | 8.995 | 8.995 | 0.00000 | match
Side_Area_cm2 | 29.3367 | 29.3367 | 0.00000 | match
Side_Coverage_pct | 44.005 | 44.005 | 0.00000 | match
Measured_Depths_Count | 0 | 0 | 0.00000 | match
Mean_Fissure_Depth_cm | 0.0 | 0 | 0.00000 | match
Estimated_Side_3D_Area_cm2 | 29.3367 | 29.3367 | 0.00000 | match
Ratio_3D_vs_2D | 1.0 | 1 | 0.00000 | match
Rugosity_Index | 0.53 | 0.53 | 0.00000 | match
Fissure_Orientation_Vector_deg | 0.0 | 0 | 0.00000 | match
Depth_Width_Ratio |  |  | n/a | match
fissure_Jaccard | 1 | 1 | 0.00000 | match
ridge_Jaccard | 1 | 1 | 0.00000 | match
Spine_Count | 5 | 5 | 0.00000 | match
Spine_Length_cm | 25.95015972215484 | 25.95015957811429 | 0.00000 | within tolerance
