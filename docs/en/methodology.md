# Bark Microquadrat Analyzer · Methods and interpretation · 1.0

Sections 1–3 cover sampling and calibration for both analyses. Sections 4–16 describe the fissure network in 4/a. Fissure analysis. Sections 17–21 cover the individual features in 4/b. Pattern analysis. The methods can share one photograph and scale. The numerical examples illustrate the calculations. Biological interpretation and accuracy require independent observations.

## 1. Sampling unit and research design

One observation is the final rectangular working image after rectification and cropping. Fissure analysis assigns every pixel to a fissure, ridge or side. A fissure is a groove identified by optical contrast and geometry. A ridge represents raised bark. A side is a candidate slope between ridge and groove when that distinction is enabled. These are operational classes. Colour alone cannot establish relative elevation.

Specify tree selection, quadrat placement and exclusion criteria before imaging. Align the trunk axis vertically. Standardize sampling height, compass aspect, illumination, focus, camera distance and wetness. Record tree and quadrat identifiers, species, circumference, diameter at breast height (DBH), bark thickness and date. Orientation in metadata indicates aspect. Image angles refer to the displayed axes. Rotating a photograph changes their interpretation.

Replicate trees across sites. Several quadrats on one tree share history and environment. Use a hierarchical analysis or aggregate by the independent sampling unit. A density scaled to one square metre still represents the observed quadrat. Small windows truncate long paths and open otherwise enclosed patches. Keep window sizes comparable.

## 2. Spatial reference and graduation mark detection

Coordinates increase rightward and downward from the upper left. Assume an isotropic rectified plane. Screen zoom and device resolution leave the calibration unchanged.

$$
p=\frac{W}{B},\qquad A=\frac{WH}{p^2}
$$

W and H are pixel width and height. B is real width in cm, p is pixels per cm and A is projected area in cm².

Trace both scales in the same direction. Sample greyscale bilinearly at roughly one-pixel intervals and use zero padding for the smoothing filter.

$$
u_i=255-g_i,\quad z_i=\frac{u_{i-1}+2u_i+u_{i+1}}4
$$

i locates a sample along a scale, g is grey level, u is darkness and z is smoothed darkness. Dark printed marks give peaks.

For sensitivity s (default 70), the threshold is min(z) + 0.85(1 − s/100) max(1, max(z) − min(z)). Interior peaks must exceed this threshold and the left neighbour and equal or exceed the right neighbour. Peaks closer than max(2, floor(n/450)) samples compete by height, where n is profile length. Increasing sensitivity admits weaker marks and more background texture.

$$
T=z_{\min}+0.85(1-s/100)\max(1,z_{\max}-z_{\min})
$$

T is the peak threshold, s is sensitivity and the two z limits are the lowest and highest smoothed values.

## 3. Calibration, rectification and cropping

Check each reference scale before calibration. When using two scales, set the same physical origin and unit spacing. Delete duplicates and add missing marks in order. A skipped division changes all subsequent coordinates.

$$
\Delta=\frac{d}{|j-i|},\qquad x_k=k\Delta
$$

i and j are distinct graduation numbers spanning d cm. Δ is cm per interval. Mark k is xₖ cm from zero.

The rectification demo uses both 10 cm scales in demo/for_rectification.jpg. Four supplier labels were removed from the scales. All four were outside the measured markings and the bark sample. Trace the highlighted positions on each scale. Load mm marks restores an editable reference set with one mark per millimetre. Including both endpoints, each scale has 101 marks numbered 0 through 100.

For calibration select mark 40 (4 cm) and mark 50 (5 cm). The 1 cm distance covers 50 − 40 = 10 intervals, so Δ = 1 cm / 10 = 0.1 cm = 1 mm. The last mark lies at 100 × 0.1 cm = 10 cm.

Central marks usually suffer less peripheral lens distortion. Short baselines can also magnify picking error. The two selected marks define the physical increment. All retained marks determine the spatial warp, so this choice cannot correct a misplaced outer mark. The application does not estimate a lens model.

### Two reference scales

For each reference scale divide the sum of consecutive mark distances in pixels by its centimetre span. Average these two scales to obtain p. Use the common horizontal interval of the two scales. Output width is the rounded product of p and this interval. At each end of the common interval, measure the straight distance between the scales at the same centimetre reading. Round the mean of these two distances to obtain the height in pixels. An extension beyond the shared interval adds no height.

$$
p=\frac{1}{2}\left(\frac{L_t}{B_t}+\frac{L_b}{B_b}\right)
$$

L denotes the sum of pixel distances along one traced scale, B its length in cm. Subscripts t and b denote top and bottom. Their mean p is in px/cm.

At each common position c interpolate the two vector coordinates T(c) and B(c) between bracketing graduation marks. For a row fraction v between 0 and 1 sample the source at (1 − v)T(c) + vB(c) with cubic interpolation. This straightens the ruled strip. Hidden surfaces and local relief cannot be recovered. A margin of m mm corresponds to mp/10 pixels before rounding. Cropping keeps p and changes A. Exclude the frame before classification.

### One reference scale

Use a flexible horizontal scale that follows the curvature of the trunk. Only the marked edge is constrained. We straighten it by linear interpolation at equal physical intervals, then sample parallel strips with the same cubic interpolation as above.

$$
p=\frac{\mathrm{round}(L)}{B},\qquad S(c,d)=T(c)+d\,\mathbf{n}
$$

L is the length of the marked path in pixels, B its calibrated span in cm and p the output pixels per cm. T(c) is the interpolated source position at distance c in cm along the scale. The unit vector n is perpendicular to the straight line joining the two endpoints and points into the selected side. S(c,d) is the source position d pixels from the scale. Sampling starts one pixel from the marked edge and stops at the greatest common depth inside the photograph. Marks must advance along the endpoint direction to prevent overlapping strips.

This approximation uses p in both directions. It can correct spacing along the reference but cannot estimate a second edge, varying magnification across the image or out-of-plane curvature. A systematic scale error affects lengths directly and areas quadratically. Density varies inversely with the estimated area. Record this limitation when pooling samples. A single-scale Bark file records the chosen side in rectification.singleScale. The CSV Rectification field carries the same side prefixed by single_scale_.

## 4. Fissure classification by tone

The browser decodes the working photo to colour pixels. OpenCV converts BGR to 8-bit Lab. L records lightness on 0–255. The a and b chromatic channels have neutral values near 128. All constants here use those encoded channels and 8-bit red, green and blue values R, G and B. They cannot be applied directly to unscaled CIE L*a*b* values.

Dark. A bilateral filter of diameter 9 and colour and spatial sigmas of 75 smooths Lab while limiting mixing across strong edges. Four-cluster k-means assigns each pixel vector x to the nearest centre μ by squared Euclidean distance. The objective is Σᵢ ‖xᵢ − μ(classᵢ)‖². OpenCV uses k-means++ seeding, ten attempts and a stopping criterion of ten iterations or centre movement within epsilon 1. The cluster with the lowest mean L supplies the dark candidates.

Reddish-brown. In the standard calculation, a pixel seeds a fissure if all four inequalities hold simultaneously. R > 1.10G, G > B, R > 50 and a > 132. This tests relative redness, warm colour order and minimum brightness. Red lichens, staining and colour casts can pass the same test.

Mixed. When the longitudinal test below fails, start with the pixelwise union of the dark and reddish-brown candidates from the standard procedure. A warm, raised surface can also pass the colour test, particularly in shade near a frame edge. Revision 1.0-r7 checks for a local trough or a strong red signal at each candidate before measuring connected areas.

$$
C\leq \max(0.45\bar{G},\,0.77B_G)
\quad\lor\quad
\bigl(W=1\ \land\ R-G\geq\max(18,\,0.30G)\bigr)
$$

C is mean green intensity in a 0.6 × 0.6 mm window. Ḡ is the image-wide mean green intensity. B_G is the mean green intensity in a wider 12 × 4 mm window centred on the same pixel. Width runs across the trunk. R and G are the pixel’s red and green levels on a 0–255 scale. W equals 1 for a linked reddish-brown candidate and 0 otherwise. The left condition accepts local depressions in brightness and very dark cores. The right condition retains strongly red candidates even when they are relatively bright. Either condition is sufficient.

Convert each window dimension to pixels, round to the nearest integer and increase even sizes by one. Limit the result to 1–511 pixels. Average with reflected borders and 8-bit rounding. Use a vertical closing of 1.5 mm on the accepted candidates to bridge short interruptions. Keep a restored pixel only within the original union and only where C is at most 82% of B_G. A pixel present in both channels counts once. Apply the usual area filtering and smoothing afterwards.

The two physical scales help distinguish the warm upper and central ridges in the Turkey oak example from the darker grooves between them. The filter uses the upright orientation of the photograph. Very faint grooves may be interrupted, and dark stains may survive. The Turkey oak images informed the thresholds. Independent reference outlines are needed to estimate classification accuracy.

Light. The simultaneous conditions are L > 110, b > 130, 128 ≤ a ≤ 148 and R ≥ G > B. This is a warm light-colour criterion. Pale glare or warm exposed wood can be misclassified. Select a tone by examining known grooves on representative trees before comparing groups.

Longitudinal bands in Reddish-brown and Mixed. Before applying the standard calculation, revision 1.0-r7 checks for persistent warm grooves on an upright trunk. A short, horizontal lenticel can have the same colour as a fissure, while a shaded side can be darker than its floor. The check therefore considers both colour and continuity along the trunk. A minimum of 2.5% of the pixels must have red exceeding green by more than 26 levels. Otherwise use the standard calculation.

Treat the bark as pale if more than 22% of its pixels have green above 175 and an absolute red–blue difference below 22. For other backgrounds, a mean green–blue excess above 18 and more than 5% of pixels with red–green excess above 26 indicate ochre bands.

Use red minus green as the signal for pale and ordinary surfaces. On ochre surfaces use red minus blue plus 0.45 times red minus green. Double the signal, add 64 and clip to 0–255. Average over an odd window whose width is the larger of 1 mm and the selected kernel width. Its height is 3.2 mm, or 4.5 mm on ochre bark. Threshold the average above 106 for pale, 100 for ordinary and 150 for ochre backgrounds.

Compare each candidate pixel value (warm or background) with its neighbours 3 mm to the right and 3 mm below. Round this offset to the nearest pixel with a minimum of one pixel. Use only locations with both neighbours. Warm coverage must be 2–70% of these locations. Changes across the trunk must occur at more than 2.5% of locations and more than 1.3 times as often as changes along the trunk. If any test fails or no locations qualify, return to standard tone processing. Otherwise close gaps along the trunk over 3.5 mm, or 2 mm on ochre surfaces.

Mixed alone also searches for separate dark grooves. Average green over 0.6 × 6 mm. Add a location if its mean is below 80, the means 2 mm to either side are both at least 30 levels brighter and the intervening 4 mm span contains no warm groove. This protects the dark flanks of warm grooves. Very wide dark grooves and shallow contrasts may be missed.

For the longitudinal calculation with Side analysis enabled, average green over 1.3 × 2.4 mm. Take levels at most 151 on pale bark or 115 otherwise. Remove isolated regions below 21 mm² and smooth over 2 mm. Fissures take precedence over sides. Remaining pixels are ridges. Sections 5 and 7 describe the standard calculation. The light tone uses a 4 mm axial closing to reconnect gaps in bright grooves.

### Local illumination on bark with warm longitudinal bands

On surfaces outside the pale and ochre groups, revision 1.0-r7 uses the mean green intensity in a 16 × 6 mm window to estimate local illumination. The longer dimension runs across the trunk. With Side analysis enabled, compare this local mean with the 90th percentile of the 1.3 × 2.4 mm means across the photo. The smaller window must average below 80% of the brighter reference and at most 115 to qualify as a side. A broad flank can fill the local window. The percentile lets brighter ridge tops elsewhere provide a reference without letting a few reflections determine the result. A strong illumination gradient can still produce false sides. Disable this option if the walls are barely visible.

Mixed also recovers short or oblique cracks when the 0.6 × 0.6 mm mean is below both 80 intensity units and 50% of the local background. Reddish-brown omits this dark-crack test. Side detection leaves the longitudinal groove candidates intact.

### Faint or extensive light bands

If the Light colour mask after axial closing covers less than 1% or more than 80% of the frame, compare the green mean in a 0.45 × 1.8 mm window with that in a 6 × 1.8 mm window. The smaller mean must exceed the larger by more than 10 levels for a nearly empty mask or 20 for an extensive one. Replace the original candidates only if the resulting bands pass the same 3 mm longitudinal test described above. Apply the usual area and line filters. Pale scales and reflective ridges may also form bands. Verify the anatomy before interpreting the result.

The earlier six-photo calibration used some ridge points that included dark flanks. Its two-class scores do not establish the accuracy of side detection. The updated visual checks distinguish sides on one example and use a combined non-fissure class elsewhere. The checks informed development and are unsuitable for estimating population accuracy.

The original colour thresholds were developed with the Betula pendula, Ulmus pumila and Broussonetia papyrifera samples. The same image tests apply to uploaded and batch photos. File names do not enter the classifier. Assess accuracy on independent, manually annotated trees before comparing species. Check orientation, white balance and shadows. Reopened sessions retain their measured masks and method revision. A former combined-bark tone is displayed as Reddish-brown. A fresh run uses the current rules.

## 5. Peripheral shading and directional linking

When the dark channel is calculated and W ≥ 16, estimate shading on an approximately quarter-resolution L image. Gaussian smoothing uses standard deviations equivalent to 0.4 cm horizontally and 0.6 cm vertically, with a 0.5-pixel lower bound in the reduced grid. The median background of the central half defines reference M. The raw central 70th percentile defines I. Nonpositive references disable correction.

For each side smooth the 70th percentile of the outer eighth vertically. Take the larger of that value divided by I and edge background divided by M. Apply full taper weight over the outer 15%, declining linearly to zero at 30%. Interpolate the gain to image resolution.

$$
a_s=\operatorname{clip}_{0,1}\left(\frac{0.9-q}{0.1}\right)
$$

q is relative edge brightness. The weight aₛ for side s ranges from 0 to 1. Clip limits its argument to that interval.

$$
g=1+a_s t\left[\operatorname{clip}_{1,2.6}\left(\frac{0.9M}{\max(1,b_0)}\right)-1\right]
$$

g is gain, aₛ is the side weight, t the taper toward the centre, M the reference brightness and b₀ the local background. Clip limits the ratio to 1–2.6.

Where g > 1 reject a dark candidate if g times filtered L exceeds the larger of 0.55M and the midpoint between the two darkest L centres. This targets peripheral shadows. A real broad dark groove at an edge can be lost. Inspect edges against the original.

For reddish-brown and light seeds, close gaps with horizontal, vertical and both diagonal line elements. Closing means dilation followed by erosion. Combine the four independently closed masks with the seeds. Axis lengths use 0.15p and diagonal grid sizes 0.15p/√2, rounded to integers, raised to odd sizes and at least three. Borders replicate the nearest pixel.

Let h = max(5, 0.30p) pixels. A linked eight-connected component needs at least max(10, floor(h/2)) pixels. It passes if its longest axis-aligned bounding extent reaches √2h. Otherwise its bounding diagonal must reach h and its minimum-area rotated rectangle must have a long edge plus one pixel of at least h. This removes isolated small colour spots before the user-defined area filter.

## 6. Spatial filters and resolution

Dilation expands the foreground to the neighbourhood covered by a structuring element. Erosion keeps locations whose neighbourhood lies inside the foreground. Closing bridges narrow breaks. Opening (erosion followed by dilation) removes narrow projections. The dark mask undergoes closing then opening with an elliptical element of diameter round(Kernel_cm × p), raised to an odd value of at least 3 pixels.

Use eight-connected components, including diagonal contacts. Min_Area_cm2 removes small components and fills small holes. Smooth the binary mask with an odd Gaussian kernel of about 0.15 cm, minimum 3 pixels. Retain values above 127. Apply Min_Line_Length_cm to both classes.

$$
a_0=A_{\min}p^2,\quad m=\max(6,\operatorname{round}(L_{\min}p))
$$

Aₘᵢₙ and Lₘᵢₙ are the chosen minimum area and length in cm² and cm. With p pixels/cm, a₀ is a pixel count and m a length in pixels.

With the demonstration defaults of 0.05 cm, 0.15 cm² and 0.05 cm at p = 100, these correspond to 5 pixels, 1,500 pixels and 6 pixels. A physical threshold can be smaller than its pixel floor. Compare photos at similar native resolution. Enlarging a small image cannot resolve thin grooves. Increasing the kernel can connect nearby grooves or eliminate thin ones, so count need not change monotonically.

## 7. Separating ridges and sides

By default every non-fissure pixel is ridge. The resulting zero side area means that sides were not classified. Enabling side analysis splits the remaining pixels using brightness, local contrast and distance. For a feature x define N(x), returning zero for a constant feature. Where the shading map exists, multiply lightness L and smoothed greyscale G by 1 + 1.2(g − 1), clipping at 255.

$$
N(x)=\frac{x-\min x}{\max x-\min x}
$$

x is a channel value. N maps the channel range to [0,1] and returns zero for a constant channel.

CLAHE limits local histogram equalization at 2 on an 8 × 8 tile grid. G uses the bilateral settings above. D is the approximate Euclidean distance to fissures (OpenCV L2, 5-pixel mask). B is L reduced to quarter size by area averaging and expanded by linear interpolation. Local σ uses an odd window based on floor(0.12p), minimum 5.

$$
\sigma=\sqrt{\max(0,\overline{L^2}-\bar L^2)}
$$

L is pixel lightness. Bars mean local averaging. σ is the local standard deviation. The zero floor protects against rounding errors.

$$
S=\frac{N(L)+N(L_c)+N(G)+1.5N(D)+N(B)+1-N(\sigma)}{7.5}
$$

S is the ridge score. N rescales each channel. L is lightness, Lc its CLAHE enhancement, G smoothed grey, D distance to fissures, B broad background and σ local variation.

Bright, smooth pixels far from grooves tend to score high. The code divides by 7.5 although the weights sum to 6.5. This rescales the score for clustering. It is not a posterior probability. Fit two k-means centres with the previous iteration settings. Scores at or above their midpoint indicate ridge. Swap labels if mean ridge L falls below mean side L.

Clean the ridge mask at twice a₀, close and open with an odd elliptical element based on 0.30p. Retain ridges of at least max(floor(3a₀), 50) pixels and sides of at least max(floor(2a₀), 30). Assign gaps to the nearest class, favouring ridge on ties. A 3 × 3 elliptical rim around fissures converts adjacent ridge pixels into side. Narrow sides may thus reflect a boundary rule rather than measured relief.

## 8. Boundary allocation and area conservation

Small isolated side regions are checked for contacts. If at least four boundary contacts support one neighbouring class and fewer than four support the other, the region can be absorbed into the first. A shading guard limits absorption into fissures near shaded edges. Changed fissures can require recalculated fissure bottoms.

Revision 1.0-r7 completes area cleaning and side allocation before measuring the lines. It labels the final mask again, including split components and long narrow arms. A region failing the area or length requirement is returned to the ridge class. A final tally, depth location, overlay and CSV therefore refer to the same retraced network.

Earlier sessions may have undergone a second boundary smoothing after line extraction. Restoring a session keeps its measured lines and depth associations. Reanalyse a copy to compare revisions.

## 9. Tracing fissure bottoms and ridge tops

The fissure bottom and ridge top are the lines traced through the interior of a fissure and a ridge respectively. They approximate the position of each feature in the image. A colour photograph alone cannot establish the true elevation minimum or maximum. Both classes use the same line extraction procedure. Reject candidates with fewer than max(12, m) pixels. Starting near the middle of the pixel list, find a farthest reachable pixel, then repeat from that pixel. Distance follows the connected patch. The two sweeps approximate its geodesic diameter. A span below m fails the length test.

Dijkstra’s algorithm minimises total travel cost inside the mask. Each step costs the mean of its endpoint costs times the step length, one pixel axially and the square root of two diagonally. A low baseline cost keeps the preference for central paths on broad ridges. Junctions and open ends can still shift the inferred line.

$$
u(r)=(r+0.5)^{-2},\qquad c(r)=0.00005+\frac{u(r)}{\max u}
$$

r is distance to background in pixels, u the inverse-square penalty and c the travel cost. Moving closer to the boundary increases the cost.

Near the frame (4 pixels), runs of contact can represent exits or a path following the edge. A span at least 2.5 times the median inward depth indicates edge-following. Distinct exit runs can anchor endpoints subject to separation checks. The exit settings include a 0.30 cm minimum and a cap of 12 frame arms. Frame contacts are censored observations. A path can continue beyond the quadrat.

A search grid targeting 40,000 pixels finds up to eight additional branches. Subtract the attachment radius from the branch length. The remainder must reach at least eight pixels, half the minimum length and 1.65 times branch width. Width here is twice the median distance from the candidate to background. Reject shortcuts that leave the patch during simplification.

Smooth coordinates over up to seven points in three passes while preserving endpoints and checking the mask. Douglas–Peucker simplification uses tolerance clamp(0.015 × path length, 1, 3) pixels. Retain segments longer than max(3, m/5) pixels. Simplification changes arc length slightly and affects measured branch positions.

## 10. Area, abundance, length and the patch inspector

Areas sum to A and percentages to 100 before rounding. Doubling a reported scale p for a fixed mask halves lengths and divides areas by four. Repeating segmentation after changing p can also change the mask itself.

$$
A_j=\frac{n_j}{p^2},\qquad C_j=100\frac{n_j}{WH}
$$

j denotes fissure, ridge or side. nⱼ is its pixel count, p pixels/cm, W and H the image dimensions in pixels. Aⱼ is area in cm² and Cⱼ percent cover.

Fissure count F is the number of distinct measured fissure identifiers. A final connected patch can contain several measured paths after boundary processing. An enclosed ridge is an eight-connected ridge patch with no pixel on any frame edge. For either count N the density per m² is 10,000 N/A. For example, three enclosed ridges on 100 cm² give 300 per m². This scaling does not reconstruct missing neighbours beyond the edge.

$$
D=\frac{10\,000N}{A}
$$

N counts measured fissures or enclosed ridge patches. A is the quadrat area in cm². D is the corresponding count per m².

Measure the lengths of fissure bottoms and ridge tops separately. Never connect the end of one branch to the beginning of another. Mean fissure length is L/F when F > 0. One branched fissure can have a large total length despite a small end-to-end span.

$$
L=\frac{1}{p}\sum_i\sqrt{(\Delta x_i)^2+(\Delta y_i)^2}
$$

Δxᵢ and Δyᵢ are consecutive pixel displacements for step i. Divide their summed distances by pixels/cm p to obtain L in cm.

The inspector highlights the eight-connected component under the pointer. For a merged fissure it uses the nearest matching fissure bottom to retrieve the measured record, with centroid fallback. A ridge uses in-patch portions of its polylines and the average of twice the distance transform at interior vertices divided by p. A side uses the long and short dimensions of a minimum-area rectangle around pixel centres. A single-pixel or linear patch can have zero rectangle width. These local width conventions differ by class.

## 11. Width distribution and fissure edge density

Divide each fissure polyline of positive length l cm into ceil(l/0.025) equal intervals. At each midpoint sample the final fissure distance transform D bilinearly. Width approximates the diameter of a locally inscribed circle. Weight by represented length ℓᵢ in cm. Use finite positive widths only. An off-centre path can underestimate width and an intersection can inflate it.

$$
n=\left\lceil\frac{l}{0.025}\right\rceil,\quad \ell_i=\frac{l}{n},\quad w_i=\frac{2D_i}{p}
$$

l is line length in cm, n the number of intervals, ℓᵢ the length represented by sample i, Dᵢ the distance to the edge in pixels and p pixels/cm. wᵢ estimates local width in cm.

Use valid widths only. Sort widths with their length weights. Interpolate between adjacent cumulative midpoints and clamp to the extreme widths beyond them. Longer fissures have more influence.

$$
T=\sum_i\ell_i,\quad \mu=\frac{\sum_i\ell_i w_i}{T},\quad \sigma=\sqrt{\frac{\sum_i\ell_i(w_i-\mu)^2}{T}}
$$

ℓᵢ weights width wᵢ by represented length. T is valid length, μ weighted mean width and σ its population standard deviation, all in cm.

$$
q_i=\frac{\sum_{j\le i}\ell_j-\ell_i/2}{T}
$$

Sort samples by width. qᵢ is the midpoint of sample i in cumulative length, ℓⱼ each interval length and T their sum. Interpolate at 0.9 for P90.

For perimeter, count horizontal and vertical changes between fissure and other pixels inside the image as U. In each 2 × 2 block add one corner to C when the top and bottom rows differ in whether they change class. Add two for a checkerboard. Otherwise add zero. Edge density P/A measures interface per projected area. The outer frame does not contribute. A winding narrow groove can have small cover and high edge density.

$$
P=\frac{U-(1-1/\sqrt{2})C}{p},\qquad D_e=\frac{P}{A}
$$

U counts grid crossings, C corrected corner events, p pixels/cm and A quadrat area in cm². P is internal boundary length in cm and Dₑ edge density in cm⁻¹.

## 12. Fissure orientation and network classification

At each sampling midpoint s form a chord between positions s − 0.05 and s + 0.05 cm on the same line, clipped at its ends. Discard negligible chords. Measure θᵢ from image horizontal. Reversing the path does not change its axis. Vertical_Orientation_Ratio_pct is 100 times the fraction of valid length within 45° of vertical, including exactly 45°, modulo 180°.

$$
\theta_i=\operatorname{atan2}(\Delta y_i,\Delta x_i),\quad V_{\%}=100\frac{\sum_{i\in J}\ell_i}{\sum_i\ell_i}
$$

θᵢ is the angle of the chord with pixel increments Δxᵢ, Δyᵢ. J contains directions within 45° of vertical. ℓᵢ denotes represented length. V% is the vertical share.

Compare the repeated directions using both the second and fourth angular harmonics.

$$
C_k=\frac{\sum_i\ell_i\cos(k\theta_i)}{\sum_i\ell_i},\quad S_k=\frac{\sum_i\ell_i\sin(k\theta_i)}{\sum_i\ell_i}
$$

θᵢ is a local direction in radians, ℓᵢ its length weight and k either 2 or 4. Cₖ and Sₖ are the weighted cosine and sine components.

$$
R_k=\sqrt{C_k^2+S_k^2},\qquad \phi_k=\frac{\operatorname{atan2}(S_k,C_k)}{k}
$$

Cₖ and Sₖ are the components above. Rₖ measures concentration from 0 to 1. φₖ is the axis in radians. k = 2 aligns opposite directions and k = 4 aligns perpendicular directions as well.

Fissure_Orientation_Vector_deg reports dispersion. A low value means parallel alignment. Return no value below or at 10⁻¹² concentration and zero when concentration differs from one by less than 10⁻¹⁴. Weakly aligned samples can exceed 90°.

$$
\sigma_\theta=\frac{180}{2\pi}\sqrt{-2\ln R_2}
$$

R₂ is twofold concentration, ln the natural logarithm and π the circle constant. σθ is angular dispersion in degrees. Near zero concentration the direction is unstable.

Longitudinal requires R₂ ≥ 0.55 and abs(φ₂) ≥ 60°. Tessellated requires R₂ < 0.55, R₄ ≥ 0.45 and abs(φ₄) ≤ 22.5°. All other valid cases are Irregular. No valid directions yield blank fields. Equal horizontal and vertical lengths give R₂ ≈ 0, R₄ = 1, vertical ratio 50% and a tessellated pattern. Parallel horizontal grooves are classified as irregular because they fail the longitudinal angle criterion. These are geometric rules referenced to the image, without species training.

## 13. V and X indices and branching intensity

Evaluate each patch and class separately. Seek the nearest projection of each segment endpoint onto another line within a = max(5, 0.08p) pixels. The projection must be more than a pixels in straight-line distance from both ends of the receiving line. This distinguishes a branch joining an interior point from a simple end-to-end continuation.

Group contacts transitively within max(a, 0.10p) pixels. Represent the group by its centroid. Count one unit per distinct unordered pair of lines there. Pair units separated by at most 0.50p pixels, including coincident units. Sort candidates by separation and then identifiers. Accept each nearest pair whose members are still unused. Each accepted pair contributes one X. Each remaining unit contributes one V by default.

For each class let Lⱼ be the total length of fissure bottoms or ridge tops in that class. Branching intensity = (V + 2X)/Lⱼ per cm if Lⱼ > 0. When paired junctions are included in V, V already includes paired units, so use V/Lⱼ. Combined indices sum ridge and fissure counts. Each per-m² value is count × 10,000/A. Three units with one pair on 6 cm give V = 1, X = 1 and 0.5 units/cm. X indicates paired attachments, which need not form a literal crossing.

$$
I_j=\frac{V_j+2X_j}{L_j}
$$

For class j, Vⱼ counts unpaired attachments, Xⱼ paired attachments and Lⱼ total line length in cm. Iⱼ is branching intensity per cm. When V already includes paired units, use V alone as the numerator.

## 14. Field depths, overlap and fissure volume

Depth must be measured independently. Select the corresponding point within 35 screen pixels of a fissure bottom. Zoom for precision. Project to the nearest point of a segment, constraining the perpendicular projection to its endpoints. Convert the entered millimetres to d cm by dividing by 10. Assign an interval [s − 1, s + 1] cm around projected arc position s, clipped to that branch. The support never continues onto another branch.

Invalid depths, absent segments, zero widths and inconsistent endpoints can exclude a reading. The interval tolerance is one pixel. Excluded_Depths_Count records exclusions. Include repeated readings with equal weight. Report dispersion only for two or more valid depths.

$$
\bar d=\frac{1}{n}\sum_i d_i,\qquad \sigma_d=\sqrt{\frac{\sum_i(d_i-\bar d)^2}{n}}
$$

n counts valid readings and dᵢ is each depth in cm. The bar denotes mean depth and σᴅ is population standard deviation in cm.

Depth_Width_Ratio is the median of individual ratios dᵢ/wᵢ using the width at each projection. A few very narrow widths can produce extreme ratios. Inspect their placement and image scale.

$$
R_{dw}=\operatorname{median}_i\left(\frac{d_i}{w_i}\right)
$$

dᵢ is measured depth and wᵢ local width at projection i in the same units. R means the dimensionless depth-to-width ratio.

For integration, group by fissure identifier and segment. Sort interval endpoints and partition the line wherever the active set changes. On each covered piece of length ℓ average active depths, widths and the two side widths separately. Measured length M is the sum of covered lengths, counting overlaps once. Coverage is 100M/L when L > 0. For instance, intervals from 1 to 3 cm and 2 to 4 cm cover 3 cm. Only the middle centimetre uses both records.

$$
M=\sum_i\ell_i,\quad C_d=100\frac{M}{L}
$$

ℓᵢ are disjoint sampled lengths in cm. M is total sampled length, L total bottom length. Cᴅ gives percent coverage by depth readings.

Assume a triangular cross-section and use the mean width and depth of each covered interval. Leave unsampled volume unestimated. Without field depths the volume is unavailable. Check sampling coverage before comparing quadrats.

$$
V=\frac12\sum_i\ell_iw_id_i,\qquad D_V=\frac{V}{A}
$$

Interval i has length ℓᵢ, mean width wᵢ and mean depth dᵢ in cm. V estimates sampled volume in cm³ and Dᵥ divides by projected area A in cm².

## 15. Side surface and rugosity

Let S be the total projected side area. At each projection, follow both normals in half-pixel steps. Leave the fissure and traverse a continuous side strip to a ridge. Its planar width b is expressed in cm. If no such strip is measurable, substitute S/(2L), the average width under a two-flank model. Side_Width_Fallback_Count counts substituted directions. A single depth can require two substitutions.

$$
b=\frac{S}{2L}
$$

b is the fallback width per flank in cm, S projected side area in cm² and L total fissure length in cm. The two flanks share the area equally.

Assume straight flanks and a locally constant depth on each covered piece. Both ratios require valid depth and positive projected side area. Ratio_3D_vs_2D refers to sides alone. Rugosity_Index refers to the entire quadrat.

$$
E=\sum_i\ell_i\sum_{j=1}^2\left(\sqrt{b_{ij}^2+d_i^2}-b_{ij}\right)
$$

ℓᵢ is length of covered piece i, dᵢ its mean depth and bᵢⱼ the projected width of flank j, all in cm. E estimates additional surface in cm².

$$
S_{3D}=S+E,\quad R_s=\frac{S+E}{S},\quad RI = 1+\frac{E}{A}
$$

S is projected side area, E extra area and A the full projected quadrat area. S₃ᴅ is estimated side surface. Rₛ compares sides alone. RI is whole-quadrat rugosity.

Example. Take A = 100 cm², S = 20 cm² and L = 20 cm. One 4 mm reading represents 2 cm at w = 0.2 cm with b₁ = b₂ = 0.3 cm. Thus d = 0.4 cm, d/w = 2, coverage = 10%, V = 0.08 cm³ and V/A = 0.0008 cm³/cm². Each slope is 0.5 cm long. E = 2 × (0.2 + 0.2) = 0.8 cm², giving 20.8 cm² of side surface, a side ratio of 1.04 and RI = 1.008.

Unmeasured surface stays planar in this estimate. Curved slopes, undercuts, fine roughness, water retention and true internal void geometry are unresolved. Report coverage and fallback count alongside RI and volume. A 3D scan or independent profile measurements are needed to evaluate these geometric assumptions.

## 16. Fissure results and quality flags

Earlier Bark files may record the experimental revision 1.0-r8-channels. The following thresholds describe those saved results only. New analyses use 1.0-r7. The historical pass required aligned arms and a gap up to 1.25 mm (at most 24 pixels). Every intervening pixel must be darker in green by at least 10 levels and 12% relative to the darker flank. When the preliminary Light mask covers more than half the frame, sustained red minus blue contrast selects yellow-brown bands instead. If Mixed covers more than 30%, retain locations at least 15% darker than the local green reference. With sides enabled, the 90th percentile of smoothed green anchors wall reassignment. Values below 88% of that reference favour sides and values at or above 96% favour crowns. Fissure pixels are protected. These are exploratory thresholds.

Analysis_Status = ok indicates a measurable network. zero_detected is a usable outcome with no retained fissures. The entire window is assigned to ridge, fissure count and length are zero and quantities requiring a fissure, such as mean width or orientation, are blank. Verify that tone, focus and filtering did not suppress actual grooves before accepting a biological absence.

low_contrast applies when either dimension is below three pixels or all RGB channel ranges are below six intensity levels. mask_saturated indicates an all-fissure mask. incomplete signals missing or inconsistent geometry. not_run indicates no completed measurement. For unusable statuses retain identity and settings, exclude the measurement fields and investigate before rerunning. Preserve missing values in statistical software.

The 67-column fissure-only CSV starts with metadata, source name, scale, area, status, analysis and segmentation versions, tone, side option and three physical thresholds. Analyzer_Version identifies the application release (1.0). Segmentation_Version retains the source of the masks, which can differ for an imported session. Min_Line_Length_cm applies to both fissure bottoms and ridge tops. Sample_ID falls back to the filename stem. ID is the stem. Image_Name retains the extension. Use unique identifiers across folders. The remaining fields follow the definitions in sections 10–15. Units appear in suffixes. Numeric export uses up to 12 significant digits. Display rounding does not set measurement precision.

## 17. Pattern analysis and the counting frame

Use 4/b. Pattern analysis for discrete surface features. A calibrated, rectified working image supplies the pixel scale. Microquadrat is the default analysis area and can run independently. Ridges only requires a classification from 4/a on the same working image. The search uses the classified ridge pixels. Fissure depth measurements do not affect it. A centre records one location. An outline records a projected footprint and supplies its area centroid as the location. The same record can carry a biological interpretation (lenticel, knob-like feature, other or unknown), a shape class and a review decision. Keep these distinctions when interpreting the results.

Frame coordinates include the top and left limits and exclude the bottom and right limits. Set m before viewing the density results and photograph sufficient extra bark to follow complete outlines.

$$
q=\frac p{10},\qquad F=\left(\frac Wq-2m\right)\left(\frac Hq-2m\right)
$$

p and q are pixels per cm and per mm. W and H are pixel dimensions, m the margin in mm on each edge. F is the rectangular frame area in mm².

Count N centres inside the frame. The area in cm² is F/100. Density per 100 cm² is 10,000N/F. For example, a 100 × 80 mm photo with a 5 mm margin has a 90 × 70 mm frame covering 63 cm². With 21 counted centres, density is 33.3 per 100 cm². The same conversion applies to a count of one kind of feature. A margin changes the population sampled as well as the denominator.

$$
D_{100}=\frac{10\,000 N}{F},\qquad D_{\mathrm{m}^2}=100D_{100}
$$

N counts eligible centres in area F in mm². D₁₀₀ and Dₘ² report features per 100 cm² and per square metre respectively.

A centre can contribute to counts and spacing without an area estimate. An outline can contribute to cover even when its centre lies outside the frame. Clip footprints to the frame, take their union and report 100 × union area / F. This counts overlaps once. In whole microquadrat mode, integrate polygon union area by splitting the frame into horizontal strips at vertex levels and edge intersections, including crossings with the frame. Within each strip the covered width varies linearly. Multiply its value at mid-height by strip height and sum. The implementation leaves cover blank if the calculation exceeds 12 million active-edge visits.

$$
C=100\frac{\left|\Omega\cap\bigcup_i P_i\right|}{|\Omega|}
$$

Ω is the sampled surface, Pᵢ each footprint and vertical bars mean area. The union counts overlap once. C is percent cover.

Cover is zero for an empty inventory. When the inventory contains only centres and at least one lies in the frame, cover is unavailable. If only some have outlines, the percentage describes the traced footprints. An outline may cross the counting frame and still be complete. An outline touching the edge of the photograph may be incomplete. Such counted objects contribute to the edge count and appear under Other in the shape summary. Size and direction summaries use counted outlines clear of that boundary.

Restricted sampling uses the intersection of the counting frame with the selected 4/a class. A pixel belongs to the frame when its centre lies inside. Round centre coordinates down to locate the class. For example, 400,000 eligible pixels at 100 px/cm represent 40 cm². Twelve centres give 30 per 100 cm². The same rules for cover, clipped outlines and unavailable rectangular statistics apply to both ridges and fissures.

$$
A_s=\frac{n_s}{p^2},\qquad D_{100}=\frac{100N}{A_s}
$$

nₛ counts selected ridge or fissure pixels inside the margin. p is pixels/cm. Aₛ is eligible area in cm², N the included centres and D₁₀₀ density per 100 cm².

For ridge cover, rasterise the union of footprints with centres on a ridge, including any parts extending into the frame from outside the counting margin. Count only occupied ridge pixel centres inside the frame, then divide by R and multiply by 100. Holes, fissures and classified sides contribute to neither numerator nor denominator. Centre-only observations supply no footprint. Treat an outline as incomplete if it reaches the photo boundary or covers an excluded pixel or a ridge pixel sharing an edge with an excluded pixel. A qualifying centre still counts, but incomplete outlines do not enter shape, size or direction measurements. For very complex outlines the implementation omits cover and marks outlines incomplete after 40 million vertex and pixel visits.

Interpret ridge results as conditional on the 4/a classification. With side analysis off, the whole inter-fissure surface is treated as ridge. Check the mask before making ecological comparisons. Dark lenticels misclassified as fissures will be missed, and narrow ridges can leave few complete outlines. Keep the segmentation settings and counting margin comparable between samples. A fresh 4/a classification invalidates the previous ridge survey. Saved sessions retain the selected area and the original mask.

## 18. Pattern detection, examples and review

With both signs enabled, shadow grouping is supplemented by a bright contrast search. Warm grouping retains the two luminance searches. Transverse candidates are checked for matching contrast on both sides of the short axis. For sufficiently strong contrast, a connected core at 52% of the smaller flank difference from the centre can restore tapered tips. Fragmented cores and large centroid shifts are rejected. The separate diamond search compares local and broad means, checks compactness, and passes the actual contour to the ordinary shape classifier. The knob search with both signs enabled additionally checks for spatially separated highlights and shadows. This cannot identify the anatomy of a projection.

Stripe and Scale are independent targets based on local contrast. Windows scale with the shorter image dimension. Stripe requires elongation of at least three, a long span at least 14% of image height and a direction close to the trunk axis. Scale retains narrow seams where native brightness opposes the adjacent surface contrast. Four-connected regions are traced around cell edges and simplified to at most 128 vertices. Sampling limits and partial-object flags still apply. Physical length limits do not select a structure type.

For each oriented stripe the visible width is projected area divided by the long span. Report the arithmetic mean of these widths, including partial stripes. Direction is half the angle of the average doubled-angle unit vector, modulo 180° relative to the adjusted transverse axis. Near-zero resultant length leaves direction undefined. Coverage is the union of visible outlines in the counting window.

The detector searches the photograph at its working resolution. Default settings use All features, either contrast polarity, lengths 0.8–80 mm and sensitivity s = 50 on a 1–100 scale. Trunk tilt and margin start at zero. Length means the longer span of an outline along its principal axes. Convert the search bounds to pixels with q, enforce a minimum of two pixels and cap the maximum at the image diagonal.

Two targets are also available for combined surveys. Test only pixels in the selected class. Transverse lenticels test both contrast signs independently by default. Compare radius 0.22 mm with 2.4 mm. Require at least 2.4 mm length, aspect ratio at least 1.5 and angle within 30° of the transverse axis. This suppresses thin axial cracks. Short gaps may merge along the same axis only if the connecting path stays in the sampled surface.

Reddish-brown lenticels use red minus green plus 0.24 times the red–blue difference. Take the smaller of the fine mean minus 22 and 1.6 times the fine minus broad mean. This target uses chromatic contrast independently of the light/dark setting. For both targets the response threshold falls linearly with sensitivity. At 50 the threshold is 14 for transverse and 12 for warm marks. Keep thicknesses of 0.32–5.5 mm, aspect ratios up to 18 and convex occupancy of at least 0.37. Warm marks with elongation above 1.8 must also be transverse. Colour and shape are evidence for review. These thresholds have no independent species-level validation.

For Transverse lenticels with Dark features selected on the entire microquadrat, check for broad dark marks on an even background. Sample 0.22 mm radius means on a regular grid. With at least 100 samples, take the median minus the 10th percentile. If this gap is at least 60 levels and at least three times the distance from the median to the 90th percentile, compare each 0.4 mm radius mean with the median. At sensitivity 50 the required drop is two thirds of the gap. Multiply this requirement by 1.5 minus sensitivity divided by 100. In this case allow widths up to 9 mm and connected areas up to 250 mm². Keep separate components apart. Touching marks may still merge. Searches restricted to ridges or fissures retain the local rule.

Compute local means from a summed-area table of integer brightness values.

$$
Y=\left\lfloor\frac{77R+150G+29B+128}{256}\right\rfloor
$$

R, G and B are the red, green and blue values of a pixel. Y is the integer brightness, rounded down after adding the half-step.

Automatic method selection. The detector works from pixels and scale. Selecting one of the bundled pattern examples loads a rectified 10 cm photograph and opens 4/b. The user starts the search. File names have no role in method selection. For at least 3 px/mm, except when searching only for light objects or knobs, sample a grid at a stride of max(1, floor(√(WH/18000))) pixels. If at least 3.5% of visible samples differ from their 3 × 3 mean by 8 brightness units or more, try grouping textured features. Otherwise use local contrast. All grouping windows are squares truncated at the image boundary, with radii rounded to pixels. Define r = max(0, (s − 50)/50).

Pattern detection ignores pixels with alpha below 128. For a photo with transparency, or for Ridges only or Fissures only, a second summed-area table counts the visible pixels inside the selected area. Each local mean divides the sum of eligible channel values by the number of eligible pixels in that window. The same restriction applies to texture probes, contrast comparisons, colour and shadow fractions, component growth and example matching. The search uses the selected surface before the counting inset is applied, preserving context near the frame boundary. Strip fragments may be joined only if the sampled line between their centres stays on visible pixels within that surface.

Transparency does not redefine the geometric area used to calculate density. Crop away transparent borders before measuring a sample.

Repeated colour marks (warm). Use this test when both polarities are allowed. Subtract the 2 mm radius mean of K from the 0.25 mm radius mean. This emphasizes small reddish areas relative to their surroundings. If 4.5–22% of the image reaches 14 units, join pixels reaching 10.5 − 2r by eight-neighbour connectivity. Require a peak P ≥ 14 − 3r, area 0.55–50 mm², length 1.2–16 mm, width ≥ 0.4 mm and length/width ≤ 10. Use this method when at least 12 components qualify.

$$
K=1.8(R-G)+0.4(R-B)-0.03(0.30R+0.59G+0.11B)
$$

R, G and B denote the three colour channels. K emphasises red excess relative to green and blue with a small brightness adjustment.

$$
s𝑤=0.45+\min(0.30,P/100)+0.10U+\min(0.10,T/250)
$$

s𝑤 is the warm-mark score. P is peak local warmth contrast, U occupied fraction of the convex hull and T brightness standard deviation.

Textured features (groups). If the colour test does not qualify, mark a pixel dark when its brightness is below the local 6 mm radius mean by at least 39% of that mean, with the required difference limited to 27–45 units. For dark fractions of 1–17%, compute the local dark fraction within 0.76 mm (radius at least two pixels). Join pixels with fraction ≥ 0.225. Require a peak P ≥ 0.36 − 0.09r, area 1–1,200 mm², length ≥ 1.6 mm and width 0.75–16 mm. With M the average fraction in the component, score it by 0.24 + 0.48M + 0.22P + 0.14U. Require at least three large features (length ≥ 4 mm and T ≥ 14) making up at least 30% of candidates. Otherwise use local contrast.

$$
s_g=0.24+0.48a+0.22P+0.14U
$$

For textured marks sɡ is the score, a and P are the average and maximum local dark fractions and U is occupied hull fraction.

Long transverse marks (strips). For detection only, take angles within 30° of the transverse direction and length/width ≥ 1.6 as possible strips when at least 10 mm long and in the large set. If at least half the large features qualify and three of the strips reach 18 mm with length/width ≥ 3, keep the strips. Join aligned fragments by convex hull if the angle difference has absolute sine below 0.30, perpendicular offset is below 0.65 times the narrower width and end gap lies between −0.50 and +0.68 times that width. The score comes from the leading fragment. Otherwise retain the groups, subtracting 0.11 for lengths below 4 mm. If at least 45% of large features have length/width ≥ 1.45 and lie within 30° of transverse, subtract 0.16 for other directions and suggest lenticel for transverse features. Section 19 defines the stricter reporting angles.

For all three grouping methods require at least five pixels and U ≥ 0.44 before taking the convex outline. Extend outlines reaching the outer detection boundary to the photo edge. Suggest lenticel for length/width ≥ 1.45 or box fill ≤ 0.67 and otherwise leave the kind unknown, subject to the transverse rule above. Filter by the selected length range before applying examples, target and final score. For matching examples use mean colour response or 100M as contrast. Grouping can join adjacent features, and lichen, peeling bark or shadows can resemble marks. These rules were developed using the repository samples. They need validation on independently annotated photos.

Local contrast (contrast). Split the search range into successive bands [a,b]. Compare square neighbourhoods of radii floor(a/12) and ceil(0.8b) pixels, truncated to the image. Let D be the smaller-window mean minus the larger-window mean. Retain light pixels with D ≥ 20 − 0.16s or dark pixels with D ≤ −(20 − 0.16s), according to the contrast choice. A higher sensitivity lowers both contrast and score thresholds.

$$
b=\min(3a,L_{\max}),\qquad t=20-0.16s
$$

a and b are the current lower and upper sizes in pixels, Lₘₐₓ is maximum length in pixels. Sensitivity s controls the brightness threshold t.

Join pixels of the same polarity by eight-neighbour connectivity. Discard regions within the outer two pixel rows or columns, those with fewer than max(5, a²/24) pixels and those occupying less than 20% of their axis-aligned bounding box. The box diagonal must reach a and its longer side must be at most 1.42b. At the box centre require at least half the local contrast threshold in the selected polarity. When the inner radius is positive, trim weak pixels at a cutoff 40% of the way from the outer to the inner mean. Retain at least five pixels.

Construct a convex polygon around the remaining pixel corners, retaining at most 128 vertices. This fills inward bends in the boundary. Keep the candidate in the band containing its longer span L. Let U be the retained pixel count divided by hull area, capped at one. Reject a candidate if width B < 2 px, L/B > 8 or U < 0.63. The exported solidity describes the final outline.

Compare the brightness at the centre to 16 equally spaced angular positions on an ellipse with semiaxes 0.73L + 1 and 0.73B + 1 pixels. Average each sample over a square of radius floor(B/8). Reverse the contrast sign for dark candidates. Use only sample positions inside the image with alpha ≥ 128. At least ten surrounding probes must be valid, at least 69% must have signed contrast ≥ 5, and mean contrast C must reach 5. Let f be the fraction passing and σ the population SD of signed contrasts.

Penalise elongated axial grooves less when the box fill is 0.64 or below. In this case the axial penalty weight is 0.15. Otherwise use 0.30.

$$
I=g\left(\frac{1-U}{0.37}\right),\quad J=(1-|\cos\theta|)g\left(\frac{e-2}{3}\right)
$$

g clips to [0,1]. U is hull occupancy, e elongation and θ angle relative to the transverse axis. I penalises gaps. J penalises long axial grooves.

$$
s_0=g\left(\frac{0.56 C}{C+\sigma+1.5T+8}+0.23g(C/35)+0.21f-0.30I-wJ\right)
$$

s₀ is initial confidence, g clips to [0,1], C and σ are mean and SD of rim contrast, T is internal brightness SD, f the passing rim fraction, I and J the penalties above and w the axial penalty weight.

In the local contrast method a provisional lenticel label requires e ≥ 1.8 or box fill ≤ 0.64. A knob label requires e ≤ 1.45 and fill ≥ 0.68 but < 0.90. Other candidates start as unknown. The All features option retains every kind. Selecting a specific biological target filters the proposals by suggested kind. Other emergence assigns the other category. These shortcuts use appearance, so anatomical identification requires independent evidence.

The search suppresses candidates at reviewed locations. With Use reviewed examples enabled, the best nearby candidate supplies a comparison template for each accepted or rejected record. Without a local match, an outline passing the contrast checks can serve directly as a template. A centre alone needs a local match.

On rerun, an accepted manual centre can receive a detector outline containing the click. Choose the closest area centroid relative to major span, up to 40% of that span. Each match is unique and keeps its manual ID. An unmatched point remains countable. The examples switch controls score adjustment separately.

Opposite polarities give zero similarity. Transfer a known accepted kind only if the strongest positive match reaches 0.55 and exceeds the strongest negative match.

$$
d=2\ln^2\frac{L_i}{L_j}+3\ln^2\frac{e_i}{e_j}+\left(\frac{\Delta Y}{48}\right)^2+\left(\frac{\Delta C}{55}\right)^2+\left(\frac{\Delta f}{0.18}\right)^2
$$

d measures mismatch between candidate i and example j. L denotes length, e elongation, ΔY brightness difference, ΔC contrast difference and Δf box-fill difference. ln is the natural logarithm.

$$
s'=g(s_0+0.24u-0.50v)\geq 0.85-0.0045s
$$

s₀ is the base score, u and v the highest similarities exp(−d) to accepted and rejected examples. g clips to [0,1]. Adjusted score s′ must meet the threshold at sensitivity s.

Rank eligible candidates by decreasing score. Two candidates compete if one centre lies inside a rectangle aligned with the other's principal axes and extending 0.52 times each full span on either side of its centre. This suppresses repeat proposals across scales but can hide touching objects. Check omissions as well as false positives. Reviewed records persist on subsequent runs and pending proposals are replaced. There is no model training across sessions.

Manual editing can correct concavities smoothed by the convex detector. A valid polygon has 3–128 vertices, no self-intersections and at least one square pixel of area. Splitting uses the infinite line through two selected points and requires two valid pieces. Merging constructs a convex hull that can fill a gap between features. Inspect both operations and redraw as needed. A sample can store at most 1,000 records, including rejected ones. If a grouping method exceeds 4,000 qualifying components it yields to the next method. To bound memory, the local contrast search reduces 8,000 temporary candidates to the highest-scoring 4,000 before continuing. A truncated search cannot support a complete inventory.

## 19. Projected shape and orientation

Measure a closed outline as a filled polygon. A single point contributes only to counts and spacing.

$$
c_i=x_i y_{i+1}-x_{i+1}y_i,\quad a=\frac{|\sum_i c_i|}{2q^2}
$$

xᵢ and yᵢ are vertex coordinates in pixels, cᵢ the signed cross product with the next vertex, q pixels/mm and a polygon area in mm². Close the polygon at the first vertex.

$$
\bar x=\frac{\sum_i(x_i+x_{i+1})c_i}{3\sum_i c_i},\quad \bar y=\frac{\sum_i(y_i+y_{i+1})c_i}{3\sum_i c_i}
$$

The bars denote the area centroid in pixels. xᵢ and yᵢ are vertex coordinates. cᵢ is each signed cross product. Adding points on a straight edge does not move the centroid.

$$
P=\frac{\sum_i\sqrt{\Delta x_i^2+\Delta y_i^2}}{q}
$$

P is closed perimeter in mm. Δxᵢ and Δyᵢ are edge displacements in pixels, q pixels/mm.

From the area covariance matrix take the principal angle ½atan2(2cov(x,y), var(x) − var(y)). When the eigenvalue gap is at most 10⁻⁹ times their sum, the angles are indeterminate. In that case the direction from the centroid to a farthest vertex provides a reference for shape fitting only. Project vertices onto this axis and its perpendicular. Divide each maximum minus minimum by q. The larger span L and smaller span B are the length and width in millimetres. Elongation is L/B, box fill is a/(LB), circularity is 4πa/P² and solidity is a divided by convex hull area. Fine boundary roughness increases P and can reduce circularity. Use comparable image resolution and tracing detail.

$$
\alpha=\frac12\operatorname{atan2}(2\sigma_{xy},\sigma_x^2-\sigma_y^2)
$$

α is principal-axis angle. σₓᵧ is area covariance. σₓ² and σᵧ² are coordinate variances over the filled polygon. atan2 preserves the quadrant.

$$
e=\frac LB,\quad f=\frac{a}{LB},\quad C=\frac{4\pi a}{P^2},\quad U=\frac a{a_h}
$$

L and B are length and width, a area, P perimeter and aₕ convex hull area. e is elongation, f box fill, C circularity and U solidity. π is the circle constant.

An ellipse and a diamond with spans 8 × 3 mm both have elongation 2.67. The ideal ellipse fills π/4 of its box and covers 6π ≈ 18.85 mm². The diamond fills half and covers 12 mm². Measuring elongation alone cannot distinguish them.

For the automatic shape label, centre the enclosing principal-axis rectangle and scale both half-spans to one. Compare the transformed polygon against the ellipse x² + y² ≤ 1 and diamond |x| + |y| ≤ 1. Each fit is intersection area divided by union area. Width below three pixels gives Other. Solidity below 0.78 gives irregular. For a score difference below 0.06, test for a diamond with rounded tips if box fill is ≤ 0.67. Expand the diamond by 10% along both axes. Classify as diamond only when this fit reaches 0.82 and exceeds the ellipse fit by more than 0.02. Other close calls fall under Other. Otherwise the winning diamond requires a score ≥ 0.76 and the winning ellipse ≥ 0.82. The latter is round if L/B < 1.2. A poor winning fit is irregular. These are operational thresholds. Retain uncertain forms and document any manual overrides.

$$
\operatorname{IoU}(P,T)=\frac{|P\cap T|}{|P\cup T|}
$$

P is the normalised polygon, T the ellipse or diamond template. IoU is common area divided by combined area. A perfect fit gives one.

Average dimensions and shape indices with equal weight per complete counted outline. Use any assigned shape override. Calculate the diamond percentage and diversity among known shapes only. Report Other separately as a share of all features. With no known shapes both indices are unavailable.

$$
p_j=\frac{n_j}{K},\quad H=-\sum_{j:p_j>0} p_j\ln p_j
$$

nⱼ counts known shapes of class j, K all known shapes, pⱼ their proportion. H is Shannon diversity in nats. ln denotes natural logarithm. Other does not enter K.

Use the image of the trunk to set tilt α clockwise from vertical. The transverse axis then lies α clockwise from image horizontal. Subtract α from the clockwise image angle of the longer span and reduce modulo 180° to obtain θ. Exclude centre-only records, isotropic outlines, widths below three pixels and shapes with L/B < 1.2 from orientation summaries. Within 20° of 0° or 180° counts as transverse, within 20° of 90° as axial. Remaining angles are oblique. Compass aspect is a separate field.

Each usable outline has equal weight. Balance ranges from +1 for transverse to −1 for axial features. Equal numbers of perpendicular features give near-zero strength, whereas parallel oblique features have high strength even if balance is zero.

$$
C=\frac1n\sum_i\cos(2\theta_i),\quad S=\frac1n\sum_i\sin(2\theta_i),\quad R=\sqrt{C^2+S^2}
$$

n is the number of usable features, θᵢ their angles relative to the transverse axis. C measures transverse versus axial balance, S the sine component and R overall alignment. Use R for R₂ in the dispersion equation in section 12.

## 20. Nearest neighbours and transverse bands

The Donnelly correction and transverse band model assume a rectangular window. Ridge-only and fissure-only results omit the aggregation ratio and band statistics because gaps and isolated patches violate those assumptions.

For at least two counted centres use the Donnelly boundary correction for the expected mean nearest-neighbour distance under complete spatial randomness.

$$
r_0=\frac12\sqrt{\frac FN}+\left(0.0514+\frac{0.041}{\sqrt N}\right)\frac{P_f}{N}
$$

r₀ is the expected mean distance in mm for random points. N is the number of centres, F the rectangular area in mm² and P𝑓 its perimeter in mm.

$$
R_{\rm NN}=\frac{\sum_i \min_{j\ne i} \|x_i-x_j\|}{N r_0}
$$

xᵢ and xⱼ are distinct records’ centre positions in mm. The minimum is the nearest distance. N is centre count and r₀ the random expectation. Rₙₙ is the aggregation ratio.

Ratios below one suggest clustering relative to this reference. Values above one suggest regular spacing. Treat these ratios as descriptive. Small N, exclusion between finite objects, duplicated centres, heterogeneous detection and gradients across the trunk all affect them. Use independent simulations with comparable geometry and size constraints to test a spatial hypothesis.

Bands describe the arrangement of centres. Elongated transverse shapes can be scattered and vertical diamonds can form transverse rows. Fit parallel strips at each of three offsets from the transverse axis (0°, −4°, +4°). Project the window onto the normal to the strips to get span D in mm. Use the following group threshold. This threshold is a search rule, with no associated significance level.

$$
w=\min(3,0.10D),\quad \mu=Nw/D,\quad k=\max(3,\lceil\mu+2\sqrt\mu\rceil)
$$

D is the frame span normal to a band, w band width in mm, N total count, μ expected count in the band and k the minimum group size.

Sort centres by their normal coordinate. Starting at each centre, collect successive centres within w. Place the centreline halfway between the extreme normal coordinates. Require the projected distance between the outermost centres along the line to cover at least 30% of its visible length in the frame. Prefer groups with more members, then smaller normal spread. Reject repeated members and lines closer together than w. Choose the offset giving the most assigned centres, then the least summed spread.

Band membership is 100 × assigned centres / N. For continuity, project each member outline onto the line, clip the intervals to its visible segment and divide the length of their union by the segment length. Report the mean percentage across bands. It is unavailable with no bands or if a member lacks an outline. Continuous projected occupancy can arise from separate objects. The photograph shows only a local segment of the trunk.

$$
M=100\frac{n_b}{N},\quad C=\frac{100}{b}\sum_{i=1}^{b}\frac{u_i}{L_i}
$$

M is membership percent, nᵦ grouped centres, N all centres. C is mean continuity percent over b bands. uᵢ is occupied union length along visible span Lᵢ.

For example, place four vertical diamonds 16 mm long and 5 mm wide in each of three horizontal rows on a 100 × 100 mm quadrat with an upright trunk. Space their centres 25 mm apart along each row and the rows 30 mm apart. All 12 centres belong to bands, but each row occupies just 20% of its visible length. Direction balance is −1. These values describe a strong transverse arrangement of individually axial features.

## 21. Pattern records and result tables

Export CSV writes one data row per sample. It includes the available fissure or pattern results, or both, with shared metadata. Image_Area_cm2 describes the entire photograph. Pattern_area identifies the sampling domain and Pattern_areaCm2 gives the area actually used for pattern density and cover. Record the counting margin and, for ridge surveys, the 4/a classification settings.

Pattern_count includes accepted and pending centres in the counting frame, matching Statistics. Pattern_reviewed_count includes only accepted centres there. The same distinction applies to the other paired measurements. Rejected features contribute to neither estimate. Pattern_accepted, Pattern_pending and Pattern_rejected describe all review records, including those outside the margin. After full review the two estimates agree. Use one scope consistently when comparing samples.

Save a Bark file to preserve individual records, outlines, corrections and decisions. A point without an outline has no measured area, perimeter, axes or direction. Missing measurements remain blank in the CSV. A reviewed count of zero can mean that review has yet to start. Check Pattern_pending, Pattern_truncated, the image and the physical detection limits before interpreting absence.

## 22. Ecological inference and validation design

Cover measures projected occupancy, edge density measures interface, and branching intensity measures attachments per path length. They answer different habitat questions. For example, compare high and low edge density at similar cover to study an association with epiphyte occurrence. Measure the organism independently. Do not equate any single index with habitat quality, biodiversity, moisture or bark age.

Select calibration trees and separate validation trees before tuning. Have independent observers delineate reference regions under a written protocol. For each class count true positive pixels TP, false positives FP and false negatives FN. Record empty denominators separately. Report confusion between classes, boundary disagreements and errors in length and branch counts. Matching area alone can hide a displaced network.

$$
\operatorname{IoU}=\frac{TP}{TP+FP+FN},\quad\operatorname{Dice}=\frac{2TP}{2TP+FP+FN}
$$

TP counts correctly included pixels, FP extra pixels and FN missed pixels against an independent reference. Both overlap scores reach 1 for perfect agreement with a nonempty reference.

Repeat reference scale placement and segmentation across observers. Vary scale and one physical threshold at a time around the chosen protocol, then check combinations. Tabulate the change in each endpoint and any changes of pattern class. Report tree-level uncertainty, for example by resampling trees with all their quadrats together. Correlated pixels and regularly spaced width samples are unsuitable as independent biological replicates.

For discrete features, have at least two independent observers mark representative images, including shadows, lichen, scars and peeling bark. Agree on a one-to-one matching rule before assessing detection. Count a matched feature as TP, an unmatched proposal as FP and a missed reference feature as FN. Report count bias, outline overlap, the smaller angle between unoriented axes and the confusion matrix for kinds and shapes. Assess raw proposals separately from the reviewed results.

$$
\mathrm{Precision}=\frac{TP}{TP+FP},\qquad \mathrm{Recall}=\frac{TP}{TP+FN}
$$

TP counts matched objects, FP unmatched detections and FN missed reference objects. Precision measures how many proposals matched. Recall measures how much of the reference was recovered.

Validate band membership against independently drawn rows. Compare the same search on random placements with matched density, frame, feature sizes and exclusion distances. The search across positions and slopes can find apparent rows by chance. A single frontal photograph cannot confirm that a band encircles the tree, distinguish all lenticels from scars or recover knob height. Check biological identity and relief in the field.

## 23. Software architecture and reproducibility

Standard fissure classifications record 1.0-r7 in Segmentation_Version. The application version remains 1.0. OpenCV starts each image with random seed 0. Both k-means calls use the iteration limit and centre displacement tolerance. Each directional closing starts from the original colour mask. The union therefore cannot propagate a bridge from one direction into another. Measurements use stable copies of component statistics when WebAssembly memory grows. Older masks retain their recorded source when reopened. Reclassification can change measurements, so keep the original sessions and apply the same revision to a comparison series.

The importer checks calibration, mask dimensions and class membership, distinct fissure identifiers and junction totals. A missing ridge mask can be reconstructed as the complement of the fissure and side masks. A missing side mask is ambiguous when side analysis was enabled. Inconsistent coverage or geometry can produce an incomplete result. A depth with conflicting units is excluded. Derived display lines in older archives need not match the original raster pixel for pixel.

Processing limits are 25 million input pixels, 13 million analysis or rectified pixels, 16,384 pixels along either edge, 4,096 pixels/cm, a 511-pixel analysis kernel and one million width samples. Rectification maps cover at most 256 rows at once. The browser keeps the original resolution. A Bark file may occupy up to 128 MiB compressed and 192 MiB expanded, including up to 32 MiB of JSON. These limits reduce memory pressure. Available memory still varies by device.

src/main.js coordinates loading and interaction. src/state/AppState.js holds the active working image, view and analysis. src/image/ImageLoader.js uses browser decoding, TIFF and BMP helpers and a lazy heic-to decoder for HEIC/HEIF. Confirm orientation, colour and scale after decoding. The sample picker lists only files packaged directly in test_images at build time. The _rectification suffix denotes a field photo requiring calibration. The other sample images and both analysis demos have a 10 cm width. Sessions retain their own scale. Matching a sample filename on a local device never applies calibration. The practice frame runs independently of the original session.

OpenCV.js runs in a Web Worker. js/v53/analysis.js validates the scale and geometry and invokes js/pipeline/analysis_v50.js. Inspect src/algorithms/segmentation.js and ridgeSideClassify.js for pixel classification, js/algorithms for fissure bottoms, ridge tops and junctions, js/v53/network.js for length-weighted measurements and js/v53/depth.js for field readings. js/v53/result.js builds the shared result row from the run snapshot. Changing a slider cannot retroactively change the settings used for an existing result.

The pattern modules in src/pattern use a dedicated detection.worker.js for the image search. detect.js and detectorShape.js generate proposals. model.js validates geometry and stores decisions, geometry.js computes individual measurements and metrics.js computes frame summaries. results.js caches the measurements while the record, image dimensions and calibration stay unchanged. csv.js produces the two pattern tables. The optional pattern_analysis and pattern_layers fields in session.json preserve pattern records and overlay choices. Reopening validates the saved outlines and recalculates statistics.

src/io/session.js packages a Bark file as a ZIP with session.json, image.png and available masks and geometry. Opening a compatible older session can remeasure stored geometry under the current definitions. Preserve the original photo and original archive separately, and record both version fields. A PNG overlay documents visual choices. A CSV alone cannot reconstruct a segmentation. The browser processes files locally. Bug Report opens a mailto link with the application version and a prompt. The user can download and manually attach the Bark file. The link carries no session data.

In session.json, pattern_analysis stores feature geometry, settings, origin and decisions. The optional pattern_summary stores the Pattern_ fields of the CSV before display rounding. On import, measurements are derived from geometry, scale and the saved ridge mask. This allows older files without a summary to be remeasured and prevents an outdated summary from overriding a correction.

Batch processing visits the open files sequentially. For a shared physical width, each photograph has its own pixel calibration. Restored sessions and individually calibrated pictures retain their own scales. Files without a scale are skipped. For a combined analysis, the two batches run separately. Each 4/b search uses its own image’s completed 4/a mask when restricted to ridges or fissures. A failed search leaves the 4/a result intact. Searches use a fresh feature inventory per image and no examples from earlier images. In ridge mode an absent or empty sampling mask is reported as a failed image. An eligible area with no detections is a valid result with count zero.

For a repeatable build use Node 24, npm ci and npm run dev. Run npm test and npm run build. Vite produces the static site. Record the Git revision, dependency lockfile, browser, input dimensions and any custom line extraction settings. Compare tests/v53 fixed geometry and CSV fixtures before changing algorithms. Check mask partition, units, missing values, overlapping depths, frame exits and saved-session round trips. Software regression tests establish consistency on those fixtures. Field accuracy requires independent observations.

## 24. Reporting and methodological references

Cite the software using the citation tool. Include the build revision, acquisition protocol, physical scale, crop, tone, thresholds, side setting, exclusion rules, number of independent trees and depth coverage. For pattern analysis also report patternVersion, target, contrast, length range, sensitivity, tilt, margin, use of examples, record limits, review protocol, numbers of complete and uncertain features, and the exported scope. Report departures from defaults. The following references explain the underlying methods. Application-specific thresholds and decision rules are defined by the software.

Zoltán L., Batári B., Szarvas G., Korda M. (2027): Bark Microquadrat Analyzer 1.0.

Zoltán, L. & Korda, M. (2025). A Novel System for the Characterization of Bark Macroscopic Morphology for Central European Woody Species. Forests 16(10), 1586. https://doi.org/10.3390/f16101586

CIE (2018). Colorimetry, 4th edition. CIE 015:2018.

Clark, P. J. & Evans, F. C. (1954). Distance to nearest neighbor as a measure of spatial relationships in populations. Ecology 35, 445–453. doi:10.2307/1931034.

Donnelly, K. (1978). Simulations to determine the variance and edge-effect of total nearest-neighbour distance. In I. Hodder (ed.), Simulation Studies in Archaeology. Cambridge University Press.

Dijkstra, E. W. (1959). A note on two problems in connexion with graphs. Numerische Mathematik 1, 269–271. doi:10.1007/BF01386390.

Douglas, D. H. & Peucker, T. K. (1973). Algorithms for the reduction of the number of points required to represent a digitized line or its caricature. The Canadian Cartographer 10, 112–122. doi:10.3138/FM57-6770-U75U-7727.

Fisher, N. I. (1993). Statistical Analysis of Circular Data. Cambridge University Press.

OpenCV 4.x. Image processing and core array operations. https://docs.opencv.org/4.x/
