# Bark Microquadrat Analyzer · Methods and interpretation · 1.0

Sections 1–3 cover sampling and calibration for both analyses. Sections 4–16 describe the fissure network in 4/a. Fissure analysis. Sections 17–21 cover the individual features in 4/b. Pattern analysis. The methods can share one photograph and scale. The numerical examples illustrate the calculations. Biological interpretation and accuracy require independent observations.

## 1. Sampling unit and research design

One observation is the final rectangular working image after rectification and cropping. Fissure analysis assigns every pixel to a fissure, ridge or side. A fissure is a groove identified by optical contrast and geometry. A ridge represents raised bark. A side is a candidate slope between ridge and groove when that distinction is enabled. These are operational classes. Colour alone cannot establish relative elevation.

Specify tree selection, quadrat placement and exclusion criteria before imaging. Align the trunk axis vertically. Standardize sampling height, compass aspect, illumination, focus, camera distance and wetness. Record tree and quadrat identifiers, species, circumference, diameter at breast height (DBH), bark thickness and date. Orientation in metadata indicates aspect. Image angles refer to the displayed axes. Rotating a photograph changes their interpretation.

Replicate trees across sites. Several quadrats on one tree share history and environment. Use a hierarchical analysis or aggregate by the independent sampling unit. A density scaled to one square metre still represents the observed quadrat. Small windows truncate long paths and open otherwise enclosed patches. Keep window sizes comparable.

## 2. Spatial reference and graduation mark detection

Coordinates x and y increase right and down from the top left. Let W and H be the working width and height in pixels. For a rectified photograph of known full width B cm, p = W/B pixels per cm. One pixel has projected area 1/p² cm². A = WH/p² is the quadrat area. The method assumes isotropic pixels in the rectified plane. Screen zoom and device pixel ratio do not enter p.

Trace the top and bottom reference scales in the same direction. Along each piecewise linear path, bilinearly sample greyscale at roughly one-pixel intervals. For grey level g, let u = 255 − g. Smooth with zᵢ = 0.25uᵢ₋₁ + 0.50uᵢ + 0.25uᵢ₊₁, using zero padding. A dark printed mark produces a peak.

For sensitivity s (default 70), the threshold is min(z) + 0.85(1 − s/100) max(1, max(z) − min(z)). Interior peaks must exceed this threshold and the left neighbour and equal or exceed the right neighbour. Peaks closer than max(2, floor(n/450)) samples compete by height, where n is profile length. Increasing sensitivity admits weaker marks and more background texture.

## 3. Calibration, rectification and cropping

Check the ordered marks manually. Remove duplicates and add omissions by projection onto the path. Set the same physical origin and unit spacing on both reference scales. Mark numbering starts at 0. If indices i and j span d cm, the interval is Δ = d/abs(j − i), and mark k has coordinate kΔ. A missing division changes the coordinates downstream. Never mix centimetre and millimetre divisions on one path.

The rectification demo uses both 10 cm scales in demo/for_rectification.jpg. Four supplier labels were removed from the scales. All four were outside the measured markings and the bark sample. Trace the highlighted positions on each scale. Load mm marks restores an editable reference set with one mark per millimetre. Including both endpoints, each scale has 101 marks numbered 0 through 100.

For calibration select mark 40 (4 cm) and mark 50 (5 cm). The 1 cm distance covers 50 − 40 = 10 intervals, so Δ = 1 cm / 10 = 0.1 cm = 1 mm. The last mark lies at 100 × 0.1 cm = 10 cm.

Central marks usually suffer less peripheral lens distortion. Short baselines can also magnify picking error. The two selected marks define the physical increment. All retained marks determine the spatial warp, so this choice cannot correct a misplaced outer mark. The application does not estimate a lens model.

For each reference scale divide the sum of consecutive mark distances in pixels by its centimetre span. Average these two scales to obtain p. Use the common horizontal interval of the two scales. Output width is the rounded product of p and this interval. Height is the rounded mean of the straight distances between the corresponding first and last endpoints of the reference scales.

At each common position c interpolate the two vector coordinates T(c) and B(c) between bracketing graduation marks. For a row fraction v between 0 and 1 sample the source at (1 − v)T(c) + vB(c) with cubic interpolation. This straightens the ruled strip. Hidden surfaces and local relief cannot be recovered. A margin of m mm corresponds to mp/10 pixels before rounding. Cropping keeps p and changes A. Exclude the frame before classification.

## 4. Fissure classification by tone

The browser decodes the working photo to colour pixels. OpenCV converts BGR to 8-bit Lab. L records lightness on 0–255. The a and b chromatic channels have neutral values near 128. All constants here use those encoded channels and 8-bit red, green and blue values R, G and B. They cannot be applied directly to unscaled CIE L*a*b* values.

Dark. A bilateral filter of diameter 9 and colour and spatial sigmas of 75 smooths Lab while limiting mixing across strong edges. Four-cluster k-means assigns each pixel vector x to the nearest centre μ by squared Euclidean distance. The objective is Σᵢ ‖xᵢ − μ(classᵢ)‖². OpenCV uses k-means++ seeding, ten attempts and a stopping criterion of ten iterations or centre movement within epsilon 1. The cluster with the lowest mean L supplies the dark candidates.

Reddish-brown. A pixel seeds a fissure if all four inequalities hold simultaneously. R > 1.10G, G > B, R > 50 and a > 132. This tests relative redness, warm colour order and minimum brightness. Red lichens, staining and colour casts can pass the same test.

Mixed. Take the pixelwise union of the processed dark and reddish-brown masks. An overlapping pixel counts once. A colour bridge can join two dark regions, so adding a detection channel can increase coverage while reducing the number of separate fissures. The demonstration uses this choice for bark with both types of groove.

Light. The simultaneous conditions are L > 110, b > 130, 128 ≤ a ≤ 148 and R ≥ G > B. This is a warm light-colour criterion. Pale glare or warm exposed wood can be misclassified. Select a tone by examining known grooves on representative trees before comparing groups.

## 5. Peripheral shading and directional linking

When the dark channel is calculated and W ≥ 16, estimate shading on an approximately quarter-resolution L image. Gaussian smoothing uses standard deviations equivalent to 0.4 cm horizontally and 0.6 cm vertically, with a 0.5-pixel lower bound in the reduced grid. The median background of the central half defines reference M. The raw central 70th percentile defines I. Nonpositive references disable correction.

For each row and side smooth the 70th percentile of the outer eighth vertically. Let q be the larger of that value divided by I and the edge background divided by M. Strength aₛ = clamp((0.9 − q)/0.1, 0, 1). Clamp confines a value to the stated limits. A taper t is 1 over the outer 15% and falls linearly to 0 at 30% from that edge. For local background b₀, gain g = 1 + aₛt[clamp(0.9M/max(1,b₀),1,2.6) − 1]. Interpolate the gain back to image resolution.

Where g > 1 reject a dark candidate if g times filtered L exceeds the larger of 0.55M and the midpoint between the two darkest L centres. This targets peripheral shadows. A real broad dark groove at an edge can be lost. Inspect edges against the original.

For reddish-brown and light seeds, close gaps with horizontal, vertical and both diagonal line elements. Closing means dilation followed by erosion. Combine the four independently closed masks with the seeds. Axis lengths use 0.15p and diagonal grid sizes 0.15p/√2, rounded to integers, raised to odd sizes and at least three. Borders replicate the nearest pixel.

Let h = max(5, 0.30p) pixels. A linked eight-connected component needs at least max(10, floor(h/2)) pixels. It passes if its longest axis-aligned bounding extent reaches √2h. Otherwise its bounding diagonal must reach h and its minimum-area rotated rectangle must have a long edge plus one pixel of at least h. This removes isolated small colour spots before the user-defined area filter.

## 6. Spatial filters and resolution

Dilation expands the foreground to the neighbourhood covered by a structuring element. Erosion keeps locations whose neighbourhood lies inside the foreground. Closing bridges narrow breaks. Opening (erosion followed by dilation) removes narrow projections. The dark mask undergoes closing then opening with an elliptical element of diameter round(Kernel_cm × p), raised to an odd value of at least 3 pixels.

Connected components include diagonal neighbours (eight-connectivity). Let a₀ = Min_Area_cm2 × p². Area cleaning discards small components and fills small complementary regions. Boundary cleanup smooths a binary 0–255 mask with a Gaussian kernel of odd size derived from 0.15p (minimum 3) and retains values above 127. A patch must also support a fissure bottom or ridge top. The shared minimum line length in pixels is m = max(6, round(Min_Line_Length_cm × p)).

With the demonstration defaults of 0.05 cm, 0.15 cm² and 0.05 cm at p = 100, these correspond to 5 pixels, 1,500 pixels and 6 pixels. A physical threshold can be smaller than its pixel floor. Compare photos at similar native resolution. Enlarging a small image cannot resolve thin grooves. Increasing the kernel can connect nearby grooves or eliminate thin ones, so count need not change monotonically.

## 7. Separating ridges and sides

By default every non-fissure pixel is ridge. The resulting zero side area means that sides were not classified. Enabling side analysis splits the remaining pixels using brightness, local contrast and distance. For a feature x define N(x) = (x − min x)/(max x − min x), returning zero for a constant feature. Where the shading map exists, multiply lightness L and smoothed greyscale G by 1 + 1.2(g − 1), clipping at 255.

S = [N(L) + N(CLAHE(L)) + N(G) + 1.5N(D) + N(B) + 1 − N(σ)]/7.5. CLAHE limits local histogram equalization at 2 on an 8 × 8 tile grid. G uses the bilateral settings above. D is the approximate Euclidean distance to fissures (OpenCV L2, 5-pixel mask). B is L reduced to quarter size by area averaging and expanded by linear interpolation. Local σ = √max(0, mean(L²) − mean(L)²) uses an odd window based on floor(0.12p), minimum 5.

Bright, smooth pixels far from grooves tend to score high. The code divides by 7.5 although the weights sum to 6.5. This rescales the score for clustering. It is not a posterior probability. Fit two k-means centres with the previous iteration settings. Scores at or above their midpoint indicate ridge. Swap labels if mean ridge L falls below mean side L.

Clean the ridge mask at twice a₀, close and open with an odd elliptical element based on 0.30p. Retain ridges of at least max(floor(3a₀), 50) pixels and sides of at least max(floor(2a₀), 30). Assign gaps to the nearest class, favouring ridge on ties. A 3 × 3 elliptical rim around fissures converts adjacent ridge pixels into side. Narrow sides may thus reflect a boundary rule rather than measured relief.

## 8. Boundary allocation and area conservation

Small isolated side regions are checked for contacts. If at least four boundary contacts support one neighbouring class and fewer than four support the other, the region can be absorbed into the first. A shading guard limits absorption into fissures near shaded edges. Changed fissures can require recalculated fissure bottoms.

For smoothing scale σ = 0.15p pixels, average two Gaussian responses with equal weight at σ and max(0.5, σ/4). Skip this step if σ < 0.5. Protect a core around fissure bottoms with elliptical radius max(1, round(t/2) + 1) where line thickness t = max(2, round(0.07p)). Reserve core pixels first, then take the highest remaining responses until the previous class area is reached.

Fissures have first choice, then ridges outside fissures, then sides. A protected core larger than the target can increase area. The final masks are mutually exclusive and cover the image. Even when area is preserved, smoothing can change edge length, width, connectedness and enclosure.

## 9. Tracing fissure bottoms and ridge tops

The fissure bottom and ridge top are the lines traced through the interior of a fissure and a ridge respectively. They approximate the position of each feature in the image. A colour photograph alone cannot establish the true elevation minimum or maximum. Both classes use the same line extraction procedure. Reject candidates with fewer than max(12, m) pixels. Starting near the middle of the pixel list, find a farthest reachable pixel, then repeat from that pixel. Distance follows the connected patch. The two sweeps approximate its geodesic diameter. A span below m fails the length test.

For distance r to background in pixels, set u = (r + 0.5)⁻² and cost c = 0.02 + u/max(u). A step costs the mean of its endpoint costs times 1 for an axial move or √2 for a diagonal. Dijkstra’s algorithm minimizes total cost inside the mask. Larger clearance lowers cost, encouraging the path to follow the centre. This is a weighted path approximation to a centre line, which can shift at bends and broad junctions.

Near the frame (4 pixels), runs of contact can represent exits or a path following the edge. A span at least 2.5 times the median inward depth indicates edge-following. Distinct exit runs can anchor endpoints subject to separation checks. The exit settings include a 0.30 cm minimum and a cap of 12 frame arms. Frame contacts are censored observations. A path can continue beyond the quadrat.

A reduced search grid targeting about 10,000 pixels finds up to three additional branches. Protrusion is branch length minus radius at attachment. Require at least max(m/2, 8, 2 × branch width) pixels, where width is twice the median distance to background along the candidate. This suppresses short bulges on broad patches.

Smooth coordinates over up to seven points in three passes while preserving endpoints and checking the mask. Douglas–Peucker simplification uses tolerance clamp(0.015 × path length, 1, 3) pixels. Retain segments longer than max(3, m/5) pixels. Simplification changes arc length slightly and affects measured branch positions.

## 10. Area, abundance, length and the patch inspector

For class j with nⱼ pixels, area Aⱼ = nⱼ/p² cm² and cover = 100 nⱼ/(WH) percent. Areas sum to A and percentages to 100 before rounding. Doubling a reported scale p for a fixed mask halves lengths and divides areas by four. Repeating segmentation after changing p can also change the mask itself.

Fissure count F is the number of distinct measured fissure identifiers. A final connected patch can contain several measured paths after boundary processing. An enclosed ridge is an eight-connected ridge patch with no pixel on any frame edge. For either count N the density per m² is 10,000 N/A. For example, three enclosed ridges on 100 cm² give 300 per m². This scaling does not reconstruct missing neighbours beyond the edge.

Sum √(Δx² + Δy²)/p over consecutive point pairs of each stored segment, separately for fissures (L) and ridges (Lᵣ). Never connect the end of one branch to the beginning of another. Mean fissure length is L/F when F > 0. One branched fissure can have a large total length despite a small end-to-end span.

The inspector highlights the eight-connected component under the pointer. For a merged fissure it uses the nearest matching fissure bottom to retrieve the measured record, with centroid fallback. A ridge uses in-patch portions of its polylines and the average of twice the distance transform at interior vertices divided by p. A side uses the long and short dimensions of a minimum-area rectangle around pixel centres. A single-pixel or linear patch can have zero rectangle width. These local width conventions differ by class.

## 11. Width distribution and fissure edge density

Divide each fissure polyline of positive length l cm into ceil(l/0.025) equal intervals. At each midpoint sample the final fissure distance transform D bilinearly. Width wᵢ = 2D/p cm approximates the diameter of a locally inscribed circle. Weight by represented length ℓᵢ in cm. Use finite positive widths only. An off-centre path can underestimate width and an intersection can inflate it.

Let T = Σℓᵢ. Mean μ = Σℓᵢwᵢ/T and population SD = √[Σℓᵢ(wᵢ − μ)²/T]. Maximum is the largest valid sample. For each sorted width form its cumulative position qᵢ = (Σⱼ≤ᵢ ℓⱼ − ℓᵢ/2)/T. Interpolate between adjacent (qᵢ, wᵢ), clamping to the extreme widths outside the sampled positions. P90 is Q(0.9). Long fissures influence these summaries more than short ones.

For perimeter, count horizontal and vertical changes between fissure and other pixels inside the image as U. In each 2 × 2 block add one corner to C when the top and bottom rows differ in whether they change class. Add two for a checkerboard. Otherwise add zero. Corrected edge length P = [U − (1 − 1/√2)C]/p cm. Edge density P/A measures interface per projected area. The outer frame does not contribute. A winding narrow groove can have small cover and high edge density.

## 12. Fissure orientation and network classification

At each sampling midpoint s form a chord between positions s − 0.05 and s + 0.05 cm on the same line, clipped at its ends. Discard negligible chords. Let θᵢ = atan2(Δy, Δx) from image horizontal. Reversing the path does not change its axis. Vertical_Orientation_Ratio_pct is 100 times the fraction of valid length within 45° of vertical, including exactly 45°, modulo 180°.

For k = 2 and 4 calculate Cₖ = Σℓᵢ cos(kθᵢ)/Σℓᵢ and Sₖ = Σℓᵢ sin(kθᵢ)/Σℓᵢ over valid directions. Rₖ = √(Cₖ² + Sₖ²) ranges from zero to one. Axis φₖ = atan2(Sₖ, Cₖ)/k. Doubling angles aligns opposite directions. Multiplying by four also aligns perpendicular directions. R₂ measures single-axis concentration and R₄ detects a repeated right-angle structure.

Despite its historical name, Fissure_Orientation_Vector_deg reports angular dispersion σθ = (180/π)√(−2 ln R₂)/2 degrees. A low value means parallel alignment. For R₂ ≤ 10⁻¹² it is undefined. For 1 − R₂ < 10⁻¹⁴ it is zero. This measure can exceed 90° for weak concentration. It does not give the direction of the dominant axis.

Longitudinal requires R₂ ≥ 0.55 and abs(φ₂) ≥ 60°. Tessellated requires R₂ < 0.55, R₄ ≥ 0.45 and abs(φ₄) ≤ 22.5°. All other valid cases are Irregular. No valid directions yield blank fields. Equal horizontal and vertical lengths give R₂ ≈ 0, R₄ = 1, vertical ratio 50% and a tessellated pattern. Parallel horizontal grooves are classified as irregular because they fail the longitudinal angle criterion. These are geometric rules referenced to the image, without species training.

## 13. V and X indices and branching intensity

Evaluate each patch and class separately. Seek the nearest projection of each segment endpoint onto another line within a = max(5, 0.08p) pixels. The projection must be more than a pixels in straight-line distance from both ends of the receiving line. This distinguishes a branch joining an interior point from a simple end-to-end continuation.

Group contacts transitively within max(a, 0.10p) pixels. Represent the group by its centroid. Count one unit per distinct unordered pair of lines there. Pair units separated by at most 0.50p pixels, including coincident units. Sort candidates by separation and then identifiers. Accept each nearest pair whose members are still unused. Each accepted pair contributes one X. Each remaining unit contributes one V by default.

For each class let Lⱼ be the total length of fissure bottoms or ridge tops in that class. Branching intensity = (V + 2X)/Lⱼ per cm if Lⱼ > 0. When paired junctions are included in V, V already includes paired units, so use V/Lⱼ. Combined indices sum ridge and fissure counts. Each per-m² value is count × 10,000/A. Three units with one pair on 6 cm give V = 1, X = 1 and 0.5 units/cm. X indicates paired attachments, which need not form a literal crossing.

## 14. Field depths, overlap and fissure volume

Depth must be measured independently. Select the corresponding point within 35 screen pixels of a fissure bottom. Zoom for precision. Project to the nearest point of a segment, constraining the perpendicular projection to its endpoints. Convert the entered millimetres to d cm by dividing by 10. Assign an interval [s − 1, s + 1] cm around projected arc position s, clipped to that branch. The support never continues onto another branch.

A missing segment, invalid depth, nonpositive local width or a saved interval inconsistent with the reconstructed endpoints by over one pixel can exclude a record. Excluded_Depths_Count tracks exclusions. For n accepted readings, mean depth is Σdᵢ/n. For n ≥ 2 report population SD = √[Σ(dᵢ − mean)²/n]. Each reading has equal weight here, including repeated positions.

Depth_Width_Ratio is the median of individual ratios dᵢ/wᵢ using the width at each projection. A few very narrow widths can produce extreme ratios. Inspect their placement and image scale.

For integration, group by fissure identifier and segment. Sort interval endpoints and partition the line wherever the active set changes. On each covered piece of length ℓ average active depths, widths and the two side widths separately. Measured length M is the sum of covered lengths, counting overlaps once. Coverage is 100M/L when L > 0. For instance, intervals from 1 to 3 cm and 2 to 4 cm cover 3 cm. Only the middle centimetre uses both records.

Assuming a triangular cross-section of width w and depth d, volume V = ½Σℓwd cm³. Volume density V/A has units cm³/cm². The product uses interval means. No volume is imputed to unsampled lengths. With no valid depths M = 0 and volume is unavailable. Two quadrats with unequal measurement effort can differ simply through coverage.

## 15. Side surface and rugosity

Let S be the total projected side area. At each projection, follow both normals in half-pixel steps. Leave the fissure and traverse a continuous side strip to a ridge. Its planar width b is expressed in cm. If no such strip is measurable, substitute S/(2L), the average width under a two-flank model. Side_Width_Fallback_Count counts substituted directions. A single depth can require two substitutions.

For a straight slope descending d over a horizontal run b, slope length is √(b² + d²). The increase over its projection is √(b² + d²) − b. Sum over both flanks and all covered pieces to get E = Σℓ[√(b₁² + d²) − b₁ + √(b₂² + d²) − b₂] cm². Estimated side surface = S + E. Ratio_3D_vs_2D = (S + E)/S. Whole-quadrat Rugosity_Index RI = 1 + E/A. Both ratios require valid depths and positive side area.

Example. Take A = 100 cm², S = 20 cm² and L = 20 cm. One 4 mm reading represents 2 cm at w = 0.2 cm with b₁ = b₂ = 0.3 cm. Thus d = 0.4 cm, d/w = 2, coverage = 10%, V = 0.08 cm³ and V/A = 0.0008 cm³/cm². Each slope is 0.5 cm long. E = 2 × (0.2 + 0.2) = 0.8 cm², giving 20.8 cm² of side surface, a side ratio of 1.04 and RI = 1.008.

Unmeasured surface stays planar in this estimate. Curved slopes, undercuts, fine roughness, water retention and true internal void geometry are unresolved. Report coverage and fallback count alongside RI and volume. A 3D scan or independent profile measurements are needed to evaluate these geometric assumptions.

## 16. Fissure results and quality flags

Analysis_Status = ok indicates a measurable network. zero_detected is a usable outcome with no retained fissures. The entire window is assigned to ridge, fissure count and length are zero and quantities requiring a fissure, such as mean width or orientation, are blank. Verify that tone, focus and filtering did not suppress actual grooves before accepting a biological absence.

low_contrast applies when either dimension is below three pixels or all RGB channel ranges are below six intensity levels. mask_saturated indicates an all-fissure mask. incomplete signals missing or inconsistent geometry. not_run indicates no completed measurement. For unusable statuses retain identity and settings, exclude the measurement fields and investigate before rerunning. Preserve missing values in statistical software.

The 67-column fissure-only CSV starts with metadata, source name, scale, area, status, analysis and segmentation versions, tone, side option and three physical thresholds. Analyzer_Version identifies the application release (1.0). Segmentation_Version retains the source of the masks, which can differ for an imported session. Min_Line_Length_cm applies to both fissure bottoms and ridge tops. Sample_ID falls back to the filename stem. ID is the stem. Image_Name retains the extension. Use unique identifiers across folders. The remaining fields follow the definitions in sections 10–15. Units appear in suffixes. Numeric export uses up to 12 significant digits. Display rounding does not set measurement precision.

## 17. Pattern analysis and the counting frame

Use 4/b. Pattern analysis for discrete surface features. A calibrated, rectified working image supplies the pixel scale. Microquadrat is the default analysis area and can run independently. Ridges only requires a classification from 4/a on the same working image. The search uses the classified ridge pixels. Fissure depth measurements do not affect it. A centre records one location. An outline records a projected footprint and supplies its area centroid as the location. The same record can carry a biological interpretation (lenticel, knob-like feature, other or unknown), a shape class and a review decision. Keep these distinctions when interpreting the results.

Write q = p/10 for pixels per mm, with p in pixels per cm. With image dimensions W and H in pixels and a margin m in millimetres, the counting frame has sides W/q − 2m and H/q − 2m in mm. Its area F in mm² is their product. Frame coordinates include the top and left limits and exclude the bottom and right limits. Set m before viewing the density results and photograph sufficient extra bark to follow complete outlines.

Count N centres inside the frame. The area in cm² is F/100. Density per 100 cm² is 10,000N/F. For example, a 100 × 80 mm photo with a 5 mm margin has a 90 × 70 mm frame covering 63 cm². With 21 counted centres, density is 33.3 per 100 cm². The same conversion applies to a count of one kind of feature. A margin changes the population sampled as well as the denominator.

A centre can contribute to counts and spacing without an area estimate. An outline can contribute to cover even when its centre lies outside the frame. Clip footprints to the frame, take their union and report 100 × union area / F. This counts overlaps once. In whole microquadrat mode, integrate polygon union area by splitting the frame into horizontal strips at vertex levels and edge intersections, including crossings with the frame. Within each strip the covered width varies linearly. Multiply its value at mid-height by strip height and sum. The implementation leaves cover blank if the calculation exceeds 12 million active-edge visits.

Cover is zero for an empty inventory. When the inventory contains only centres and at least one lies in the frame, cover is unavailable. If only some have outlines, the percentage describes the traced footprints. An outline may cross the counting frame and still be complete. An outline touching the edge of the photograph may be incomplete. Such counted objects contribute to the edge count and appear under Other in the shape summary. Size and direction summaries use counted outlines clear of that boundary.

Ridge sampling. Let R be the number of classified ridge pixels whose centres fall inside the counting frame. Pixel (i,j) has centre (i + 0.5, j + 0.5). The analysed area is R/p² cm². Count a feature only if its centre lies inside the frame and the corresponding pixel, obtained by rounding both coordinates down, belongs to a ridge. Density per 100 cm² is 100Np²/R. At 100 px/cm, 400,000 ridge pixels give 40 cm². Twelve counted features on those ridges give 30 per 100 cm² of ridge surface. A zero denominator precludes analysis.

For ridge cover, rasterise the union of footprints with centres on a ridge, including any parts extending into the frame from outside the counting margin. Count only occupied ridge pixel centres inside the frame, then divide by R and multiply by 100. Holes, fissures and classified sides contribute to neither numerator nor denominator. Centre-only observations supply no footprint. Treat an outline as incomplete if it reaches the photo boundary or covers an excluded pixel or a ridge pixel sharing an edge with an excluded pixel. A qualifying centre still counts, but incomplete outlines do not enter shape, size or direction measurements. For very complex outlines the implementation omits cover and marks outlines incomplete after 40 million vertex and pixel visits.

Interpret ridge results as conditional on the 4/a classification. With side analysis off, the whole inter-fissure surface is treated as ridge. Check the mask before making ecological comparisons. Dark lenticels misclassified as fissures will be missed, and narrow ridges can leave few complete outlines. Keep the segmentation settings and counting margin comparable between samples. A fresh 4/a classification invalidates the previous ridge survey. Saved sessions retain the selected area and the original mask.

## 18. Pattern detection, examples and review

The detector searches the photograph at its working resolution. Default settings use All features, either contrast polarity, lengths 0.8–80 mm and sensitivity s = 50 on a 1–100 scale. Trunk tilt and margin start at zero. Length means the longer span of an outline along its principal axes. Convert the search bounds to pixels with q, enforce a minimum of two pixels and cap the maximum at the image diagonal.

Use a summed-area table of integer brightness Y = floor((77R + 150G + 29B + 128)/256).

Automatic method selection. The detector works from pixels and scale. Selecting one of the five GitHub pattern examples loads a rectified 10 cm photograph and opens 4/b. The user starts the search. File names have no role in method selection. For at least 3 px/mm, except when searching only for light objects or knobs, sample a grid at a stride of max(1, floor(√(WH/18000))) pixels. If at least 3.5% of visible samples differ from their 3 × 3 mean by 8 brightness units or more, try grouping textured features. Otherwise use local contrast. All grouping windows are squares truncated at the image boundary, with radii rounded to pixels. Define r = max(0, (s − 50)/50).

For Ridges only, use a second summed-area table counting visible ridge pixels (alpha ≥ 128). Each local mean divides the sum of eligible channel values by the number of eligible pixels in that window. The same restriction applies to texture probes, contrast comparisons, colour and shadow fractions, component growth and example matching. The search uses the ridge surface before the counting inset is applied, preserving context near the frame boundary. Strip fragments may be joined only if the sampled line between their centres stays on ridges.

Repeated colour marks (warm). With both polarities allowed, calculate K = 1.8(R − G) + 0.4(R − B) − 0.03(0.30R + 0.59G + 0.11B). Subtract the 2 mm radius mean of K from the 0.25 mm radius mean. This emphasizes small reddish areas relative to their surroundings. If 4.5–22% of the image reaches 14 units, join pixels reaching 10.5 − 2r by eight-neighbour connectivity. Require a peak P ≥ 14 − 3r, area 0.55–50 mm², length 1.2–16 mm, width ≥ 0.4 mm and length/width ≤ 10. Use this method when at least 12 components qualify. Score each by 0.45 + min(0.30, P/100) + 0.10U + min(0.10, T/250), with U the pixel area divided by convex hull area and T the population SD of brightness within the component.

Textured features (groups). If the colour test does not qualify, mark a pixel dark when its brightness is below the local 6 mm radius mean by at least 39% of that mean, with the required difference limited to 27–45 units. For dark fractions of 1–17%, compute the local dark fraction within 0.76 mm (radius at least two pixels). Join pixels with fraction ≥ 0.225. Require a peak P ≥ 0.36 − 0.09r, area 1–1,200 mm², length ≥ 1.6 mm and width 0.75–16 mm. With M the average fraction in the component, score it by 0.24 + 0.48M + 0.22P + 0.14U. Require at least three large features (length ≥ 4 mm and T ≥ 14) making up at least 30% of candidates. Otherwise use local contrast.

Long transverse marks (strips). For detection only, take angles within 30° of the transverse direction and length/width ≥ 1.6 as possible strips when at least 10 mm long and in the large set. If at least half the large features qualify and three of the strips reach 18 mm with length/width ≥ 3, keep the strips. Join aligned fragments by convex hull if the angle difference has absolute sine below 0.30, perpendicular offset is below 0.65 times the narrower width and end gap lies between −0.50 and +0.68 times that width. The score comes from the leading fragment. Otherwise retain the groups, subtracting 0.11 for lengths below 4 mm. If at least 45% of large features have length/width ≥ 1.45 and lie within 30° of transverse, subtract 0.16 for other directions and suggest lenticel for transverse features. Section 19 defines the stricter reporting angles.

For all three grouping methods require at least five pixels and U ≥ 0.44 before taking the convex outline. Extend outlines reaching the outer detection boundary to the photo edge. Suggest lenticel for length/width ≥ 1.45 or box fill ≤ 0.67 and otherwise leave the kind unknown, subject to the transverse rule above. Filter by the selected length range before applying examples, target and final score. For matching examples use mean colour response or 100M as contrast. Grouping can join adjacent features, and lichen, peeling bark or shadows can resemble marks. These rules were developed using the repository samples. They need validation on independently annotated photos.

Local contrast (contrast). Split the search range into successive bands [a,b] with b = min(3a, maximum). Compare square neighbourhoods of radii floor(a/12) and ceil(0.8b) pixels, truncated to the image. Let D be the smaller-window mean minus the larger-window mean. Retain light pixels with D ≥ 20 − 0.16s or dark pixels with D ≤ −(20 − 0.16s), according to the contrast choice. A higher sensitivity lowers both contrast and score thresholds.

Join pixels of the same polarity by eight-neighbour connectivity. Discard regions within the outer two pixel rows or columns, those with fewer than max(5, a²/24) pixels and those occupying less than 20% of their axis-aligned bounding box. The box diagonal must reach a and its longer side must be at most 1.42b. At the box centre require at least half the local contrast threshold in the selected polarity. When the inner radius is positive, trim weak pixels at a cutoff 40% of the way from the outer to the inner mean. Retain at least five pixels.

Construct a convex polygon around the remaining pixel corners, retaining at most 128 vertices. This fills inward bends in the boundary. Keep the candidate in the band containing its longer span L. Let U be the retained pixel count divided by hull area, capped at one. Reject a candidate if width B < 2 px, L/B > 8 or U < 0.63. The exported solidity describes the final outline.

Compare the brightness at the centre to 16 equally spaced angular positions on an ellipse with semiaxes 0.73L + 1 and 0.73B + 1 pixels. Average each sample over a square of radius floor(B/8). Reverse the contrast sign for dark candidates. Use only sample positions inside the image with alpha ≥ 128. At least ten surrounding probes must be valid, at least 69% must have signed contrast ≥ 5, and mean contrast C must reach 5. Let f be the fraction passing and σ the population SD of signed contrasts.

Let g(x) clamp x to [0,1], e = L/B and θ be the long-axis angle relative to the trunk's transverse direction. Define I = g((1 − U)/0.37) and J = (1 − |cos θ|)g((e − 2)/3). Write T for the population SD of brightness among retained pixels. The initial score is g(0.56C/(C + σ + 1.5T + 8) + 0.23g(C/35) + 0.21f − 0.30I − wJ). Use w = 0.15 for box fill ≤ 0.64 and 0.30 otherwise. The J penalty downweights long axial grooves, with a smaller penalty for tapered outlines such as diamonds. It can also suppress genuine elongated axial features. Treat the score as a ranking heuristic. It has no probability calibration.

In the local contrast method a provisional lenticel label requires e ≥ 1.8 or box fill ≤ 0.64. A knob label requires e ≤ 1.45 and fill ≥ 0.68 but < 0.90. Other candidates start as unknown. The All features option retains every kind. Selecting a specific biological target filters the proposals by suggested kind. Other emergence assigns the other category. These shortcuts use appearance, so anatomical identification requires independent evidence.

The search suppresses candidates at reviewed locations. With Use reviewed examples enabled, the best nearby candidate supplies a comparison template for each accepted or rejected record. Without a local match, an outline passing the contrast checks can serve directly as a template. A centre alone needs a local match.

For the same contrast polarity compare candidate i with example j by similarity exp(−2 ln²(Lᵢ/Lⱼ) − 3 ln²(eᵢ/eⱼ) − (ΔY/48)² − (ΔC/55)² − (Δfill/0.18)²). ΔY compares central brightness. Opposite polarities give zero. Let u and v be the highest similarities to accepted and rejected examples, respectively, or zero when absent. A known positive kind can transfer if u ≥ 0.55 and u > v. Adjust the score by +0.24u − 0.50v, clamp it and require at least 0.85 − 0.0045s.

Rank eligible candidates by decreasing score. Two candidates compete if one centre lies inside a rectangle aligned with the other's principal axes and extending 0.52 times each full span on either side of its centre. This suppresses repeat proposals across scales but can hide touching objects. Check omissions as well as false positives. Reviewed records persist on subsequent runs and pending proposals are replaced. There is no model training across sessions.

Manual editing can correct concavities smoothed by the convex detector. A valid polygon has 3–128 vertices, no self-intersections and at least one square pixel of area. Splitting uses the infinite line through two selected points and requires two valid pieces. Merging constructs a convex hull that can fill a gap between features. Inspect both operations and redraw as needed. A sample can store at most 1,000 records, including rejected ones. If a grouping method exceeds 4,000 qualifying components it yields to the next method. To bound memory, the local contrast search reduces 8,000 temporary candidates to the highest-scoring 4,000 before continuing. A truncated search cannot support a complete inventory.

## 19. Projected shape and orientation

For polygon vertices (xᵢ,yᵢ) in pixel coordinates, close the path with the first vertex. Let cᵢ = xᵢyᵢ₊₁ − xᵢ₊₁yᵢ. Area a = |Σcᵢ|/(2q²) mm² and perimeter P = Σ√(Δxᵢ² + Δyᵢ²)/q mm. The x coordinate of the centroid in pixels is Σ(xᵢ + xᵢ₊₁)cᵢ/(3Σcᵢ), and similarly for y. Measurements refer to the enclosed polygon. Tracing more vertices along one straight side does not give it extra weight.

From the area covariance matrix take the principal angle ½atan2(2cov(x,y), var(x) − var(y)). When the eigenvalue gap is at most 10⁻⁹ times their sum, the angles are indeterminate. In that case the direction from the centroid to a farthest vertex provides a reference for shape fitting only. Project vertices onto this axis and its perpendicular. Divide each maximum minus minimum by q. The larger span L and smaller span B are the length and width in millimetres. Elongation is L/B, box fill is a/(LB), circularity is 4πa/P² and solidity is a divided by convex hull area. Fine boundary roughness increases P and can reduce circularity. Use comparable image resolution and tracing detail.

An ellipse and a diamond with spans 8 × 3 mm both have elongation 2.67. The ideal ellipse fills π/4 of its box and covers 6π ≈ 18.85 mm². The diamond fills half and covers 12 mm². Measuring elongation alone cannot distinguish them.

For the automatic shape label, centre the enclosing principal-axis rectangle and scale both half-spans to one. Compare the transformed polygon against the ellipse x² + y² ≤ 1 and diamond |x| + |y| ≤ 1. Each fit is intersection area divided by union area. Width below three pixels gives Other. Solidity below 0.78 gives irregular. For a score difference below 0.06, test for a diamond with rounded tips if box fill is ≤ 0.67. Expand the diamond by 10% along both axes. Classify as diamond only when this fit reaches 0.82 and exceeds the ellipse fit by more than 0.02. Other close calls fall under Other. Otherwise the winning diamond requires a score ≥ 0.76 and the winning ellipse ≥ 0.82. The latter is round if L/B < 1.2. A poor winning fit is irregular. These are operational thresholds. Retain uncertain forms and document any manual overrides.

Average length, width, area, elongation, circularity, solidity and fill across complete counted outlines with equal weight. Shape counts use the assigned class when overridden. With K known shapes and nⱼ in class j, the diamond percentage is 100n_diamond/K and shape diversity is −Σ(nⱼ/K)ln(nⱼ/K) over nonempty classes, in nats. Both are unavailable if K = 0. Report the count in Other and its share of all counted features alongside them. Multiply the density per 100 cm² by 100 for features per square metre. This entropy measures diversity of observed shapes.

Use the image of the trunk to set tilt α clockwise from vertical. The transverse axis then lies α clockwise from image horizontal. Subtract α from the clockwise image angle of the longer span and reduce modulo 180° to obtain θ. Exclude centre-only records, isotropic outlines, widths below three pixels and shapes with L/B < 1.2 from orientation summaries. Within 20° of 0° or 180° counts as transverse, within 20° of 90° as axial. Remaining angles are oblique. Compass aspect is a separate field.

Direction percentages use the n usable angles as denominator. For these angles compute C = Σcos(2θ)/n, S = Σsin(2θ)/n and R = √(C² + S²), converting degrees to radians in the trigonometric functions. Each object has equal weight. Direction balance C ranges from +1 for fully transverse to −1 for fully axial features. Orientation strength R measures concentration about any one axis. Equal numbers of axial and transverse features give C ≈ 0, as does a set of 45° features. R separates these examples, approaching zero for the first and one for the second. Angular dispersion is (180/π)√(−2 ln R)/2 degrees for R > 10⁻¹². Section 12 uses fissure path lengths and image axes, so its outputs answer a different question.

## 20. Nearest neighbours and transverse bands

The Donnelly correction and transverse band model assume a rectangular window. Ridge-only results omit the aggregation ratio and band statistics because gaps and isolated patches violate those assumptions.

For each of N ≥ 2 counted centres, take the shortest Euclidean distance to another counted centre. The aggregation ratio uses their arithmetic mean divided by the expected mean under complete spatial randomness. With rectangular frame area F in mm² and perimeter P_f in mm, the Donnelly approximation for the expected mean is 0.5√(F/N) + (0.0514 + 0.041/√N)P_f/N. The boundary correction applies to the expectation.

Ratios below one suggest clustering relative to this reference. Values above one suggest regular spacing. Treat these ratios as descriptive. Small N, exclusion between finite objects, duplicated centres, heterogeneous detection and gradients across the trunk all affect them. Use independent simulations with comparable geometry and size constraints to test a spatial hypothesis.

Bands describe the arrangement of centres. Elongated transverse shapes can be scattered and vertical diamonds can form transverse rows. Fit parallel strips at each of three offsets from the transverse axis (0°, −4°, +4°). Project the window onto the normal to the strips to get span D in mm. Set strip width w = min(3 mm, 0.10D), μ = Nw/D and the minimum group size to max(3, ceil(μ + 2√μ)). This threshold is a search rule, with no associated significance level.

Sort centres by their normal coordinate. Starting at each centre, collect successive centres within w. Place the centreline halfway between the extreme normal coordinates. Require the projected distance between the outermost centres along the line to cover at least 30% of its visible length in the frame. Prefer groups with more members, then smaller normal spread. Reject repeated members and lines closer together than w. Choose the offset giving the most assigned centres, then the least summed spread.

Band membership is 100 × assigned centres / N. For continuity, project each member outline onto the line, clip the intervals to its visible segment and divide the length of their union by the segment length. Report the mean percentage across bands. It is unavailable with no bands or if a member lacks an outline. Continuous projected occupancy can arise from separate objects. The photograph shows only a local segment of the trunk.

For example, place four vertical diamonds 16 mm long and 5 mm wide in each of three horizontal rows on a 100 × 100 mm quadrat with an upright trunk. Space their centres 25 mm apart along each row and the rows 30 mm apart. All 12 centres belong to bands, but each row occupies just 20% of its visible length. Direction balance is −1. These values describe a strong transverse arrangement of individually axial features.

## 21. Pattern records and result tables

Export CSV writes one data row per sample. It includes the available fissure or pattern results, or both, with shared metadata. Image_Area_cm2 describes the entire photograph. Pattern_area identifies the sampling domain and Pattern_areaCm2 gives the area actually used for pattern density and cover. Record the counting margin and, for ridge surveys, the 4/a classification settings.

Pattern_count includes accepted and pending centres in the counting frame, matching Statistics. Pattern_reviewed_count includes only accepted centres there. The same distinction applies to the other paired measurements. Rejected features contribute to neither estimate. Pattern_accepted, Pattern_pending and Pattern_rejected describe all review records, including those outside the margin. After full review the two estimates agree. Use one scope consistently when comparing samples.

Save a .bark session to preserve individual records, outlines, corrections and decisions. A point without an outline has no measured area, perimeter, axes or direction. Missing measurements remain blank in the CSV. A reviewed count of zero can mean that review has yet to start. Check Pattern_pending, Pattern_truncated, the image and the physical detection limits before interpreting absence.

## 22. Ecological inference and validation design

Cover measures projected occupancy, edge density measures interface, and branching intensity measures attachments per path length. They answer different habitat questions. For example, compare high and low edge density at similar cover to study an association with epiphyte occurrence. Measure the organism independently. Do not equate any single index with habitat quality, biodiversity, moisture or bark age.

Select calibration trees and separate validation trees before tuning. Have independent observers delineate reference regions under a written protocol. For each class count true positive pixels TP, false positives FP and false negatives FN. Intersection over union = TP/(TP + FP + FN). Dice = 2TP/(2TP + FP + FN). Record empty denominators separately. Report confusion between classes, boundary disagreements and errors in length and branch counts. Matching area alone can hide a displaced network.

Repeat reference scale placement and segmentation across observers. Vary scale and one physical threshold at a time around the chosen protocol, then check combinations. Tabulate the change in each endpoint and any changes of pattern class. Report tree-level uncertainty, for example by resampling trees with all their quadrats together. Correlated pixels and regularly spaced width samples are unsuitable as independent biological replicates.

For discrete features, have at least two independent observers mark representative images, including shadows, lichen, scars and peeling bark. Agree on a one-to-one matching rule before assessing detection. Count a matched feature as TP, an unmatched proposal as FP and a missed reference feature as FN. Precision = TP/(TP + FP), recall = TP/(TP + FN). Report count bias, outline overlap, the smaller angle between unoriented axes and the confusion matrix for kinds and shapes. Assess raw proposals separately from the reviewed results.

Validate band membership against independently drawn rows. Compare the same search on random placements with matched density, frame, feature sizes and exclusion distances. The search across positions and slopes can find apparent rows by chance. A single frontal photograph cannot confirm that a band encircles the tree, distinguish all lenticels from scars or recover knob height. Check biological identity and relief in the field.

## 23. Software architecture and reproducibility

Fresh fissure classifications record 1.0-r2 in Segmentation_Version. The application version remains 1.0. OpenCV starts each image with random seed 0. Both k-means calls use the iteration limit and centre displacement tolerance. Each directional closing starts from the original colour mask. The union therefore cannot propagate a bridge from one direction into another. Measurements use stable copies of component statistics when WebAssembly memory grows. Older masks retain their recorded source when reopened. Reclassification can change measurements, so keep the original sessions and apply the same revision to a comparison series.

The importer checks calibration, mask dimensions and class membership, distinct fissure identifiers and junction totals. A missing ridge mask can be reconstructed as the complement of the fissure and side masks. A missing side mask is ambiguous when side analysis was enabled. Inconsistent coverage or geometry can produce an incomplete result. A depth with conflicting units is excluded. Derived display lines in older archives need not match the original raster pixel for pixel.

Processing limits are 25 million input pixels, 13 million analysis or rectified pixels, 16,384 pixels along either edge, 4,096 pixels/cm, a 511-pixel analysis kernel and one million width samples. Rectification maps cover at most 256 rows at once. The browser keeps the original resolution. A .bark archive may occupy up to 128 MiB compressed and 192 MiB expanded, including up to 32 MiB of JSON. ZIP batches pause after the completed image that brings the part to roughly 64 MiB. These limits reduce memory pressure. Available memory still varies by device.

src/main.js coordinates loading and interaction. src/state/AppState.js holds the active working image, view and analysis. src/image/ImageLoader.js uses browser decoding, TIFF and BMP helpers and a lazy heic-to decoder for HEIC/HEIF. Confirm orientation, colour and scale after decoding. The repository picker treats demo/for_analysis.png and images in test_images as rectified and 10 cm wide, except for the five original field photos with printed scales listed in src/io/repository.js. This calibration depends on the repository path. It does not apply to a local file with the same name. Raw photos require reference scales. The practice frame runs independently of the original session.

OpenCV.js runs in a Web Worker. js/v53/analysis.js validates the scale and geometry and invokes js/pipeline/analysis_v50.js. Inspect src/algorithms/segmentation.js and ridgeSideClassify.js for pixel classification, js/algorithms for fissure bottoms, ridge tops and junctions, js/v53/network.js for length-weighted measurements and js/v53/depth.js for field readings. js/v53/result.js builds the shared result row from the run snapshot. Changing a slider cannot retroactively change the settings used for an existing result.

The pattern modules in src/pattern use a dedicated detection.worker.js for the image search. detect.js and detectorShape.js generate proposals. model.js validates geometry and stores decisions, geometry.js computes individual measurements and metrics.js computes frame summaries. results.js caches the measurements while the record, image dimensions and calibration stay unchanged. csv.js produces the two pattern tables. The optional pattern_analysis and pattern_layers fields in session.json preserve pattern records and overlay choices. Reopening validates the saved outlines and recalculates statistics.

src/io/session.js packages a .bark ZIP with session.json, image.png and available masks and geometry. Opening a compatible older session can remeasure stored geometry under the current definitions. Preserve the original photo and original archive separately, and record both version fields. A PNG overlay documents visual choices. A CSV alone cannot reconstruct a segmentation. The browser processes files locally. Bug Report opens a mailto link with the application version and a prompt. The user can download and manually attach the .bark file. The link carries no session data.

In session.json, pattern_analysis stores feature geometry, settings, origin and decisions. The optional pattern_summary stores the Pattern_ fields of the CSV before display rounding. On import, measurements are derived from geometry, scale and the saved ridge mask. This allows older files without a summary to be remeasured and prevents an outdated summary from overriding a correction.

Batch processing handles images sequentially at the selected physical width, recalculating the scale from each image’s pixel width. The combined mode passes the current image’s classification to 4/b. Searches use a fresh feature inventory per image and no examples from earlier images. In ridge mode an absent or empty sampling mask is reported as a failed image. An eligible area with no detections is a valid result with count zero.

For a repeatable build use Node 24, npm ci and npm run dev. Run npm test and npm run build. Vite produces the static site. Record the Git revision, dependency lockfile, browser, input dimensions and any custom line extraction settings. Compare tests/v53 fixed geometry and CSV fixtures before changing algorithms. Check mask partition, units, missing values, overlapping depths, frame exits and saved-session round trips. Software regression tests establish consistency on those fixtures. Field accuracy requires independent observations.

## 24. Reporting and methodological references

Cite the software using the citation tool. Include the build revision, acquisition protocol, physical scale, crop, tone, thresholds, side setting, exclusion rules, number of independent trees and depth coverage. For pattern analysis also report patternVersion, target, contrast, length range, sensitivity, tilt, margin, use of examples, record limits, review protocol, numbers of complete and uncertain features, and the exported scope. Report departures from defaults. The following references explain the underlying methods. Application-specific thresholds and decision rules are defined by the software.

CIE (2018). Colorimetry, 4th edition. CIE 015:2018.

Clark, P. J. & Evans, F. C. (1954). Distance to nearest neighbor as a measure of spatial relationships in populations. Ecology 35, 445–453. doi:10.2307/1931034.

Donnelly, K. (1978). Simulations to determine the variance and edge-effect of total nearest-neighbour distance. In I. Hodder (ed.), Simulation Studies in Archaeology. Cambridge University Press.

Dijkstra, E. W. (1959). A note on two problems in connexion with graphs. Numerische Mathematik 1, 269–271. doi:10.1007/BF01386390.

Douglas, D. H. & Peucker, T. K. (1973). Algorithms for the reduction of the number of points required to represent a digitized line or its caricature. The Canadian Cartographer 10, 112–122. doi:10.3138/FM57-6770-U75U-7727.

Fisher, N. I. (1993). Statistical Analysis of Circular Data. Cambridge University Press.

OpenCV 4.x. Image processing and core array operations. https://docs.opencv.org/4.x/
