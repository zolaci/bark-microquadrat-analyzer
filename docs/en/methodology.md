# Bark Microquadrat Analyzer · Technical guide to v53

This guide describes the implemented measurements, their interpretation and the software that produces them. The sampling unit is the calibrated, cropped photograph. All areas refer to its projected plane unless explicitly labelled 3D.

## 1. Sampling design and ecological interpretation

Record tree identity, species, stem circumference or DBH, bark thickness, aspect, sampling height and date. Use the comment field for information without a dedicated field. Keep the trunk axis vertical. Match field width, resolution, moisture conditions, lighting and processing settings across treatments. Shadows, wet bark, lichens and scale bars can all mimic fissures. Save original photographs alongside the sessions.

Fissure cover describes how much projected bark is occupied by cracks. Edge density measures contact between fissure and surrounding classes. Branch density and enclosed ridges describe network subdivision. Depth and side geometry provide proxies for sheltered space and additional surface. These descriptors can support hypotheses about refuges, water retention or colonisation. Testing those hypotheses requires independent observations of organisms or microclimate.

A cropped boundary truncates branches and can open a previously enclosed ridge. Use comparable quadrat sizes. Treat several photographs of the same tree as nested observations. Report the number of trees, sampling design, rejected images, measured fraction of spine length and sensitivity to slider values. Check representative masks against independent annotations before comparing groups.

## 2. Calibration and physical units

For a known width W cm and Nₓ columns, scale p = Nₓ / W pixels per cm. Image area A = NₓNᵧ / p² cm². A class of n pixels covers n / p² cm² or 100n / (NₓNᵧ) percent. A count C corresponds to 10,000C / A per m². An error in scale affects lengths inversely and areas inversely squared.

For raw photographs, src/algorithms/rectification.js samples the drawn ruler paths, smooths the signal and detects peaks. Correct missing marks before calibration. Two tick indices i and j separated by d cm imply a spacing d / |j − i|. Both paths are interpolated at common horizontal centimetre positions. Each output row interpolates between the two source paths. OpenCV remaps using cubic interpolation. This corrects the sampled geometry but cannot recover occluded surfaces.

## 3. Segmentation and masks

js/v53/analysis.js validates inputs and calls js/pipeline/analysis_v50.js with v53 enabled. src/algorithms/segmentation.js converts the image to Lab. Dark mode applies bilateral filtering and four-cluster k-means, selects the darkest cluster and checks candidates against a lateral illumination correction. An elliptical closing then opening uses an odd kernel of at least three pixels derived from Kernel_cm × p.

Reddish-brown and Light use colour tests. js/v53/colour.js links colour candidates horizontally, vertically and diagonally at approximately 0.15 cm. Mixed combines dark and reddish-brown candidates. Eight-connected components are filtered by minimum area and spine length. Defaults are 0.05 cm for the kernel, 0.15 cm² for area and 0.05 cm for length. Pixel rounding limits the effect of small adjustments at low resolution.

With side analysis enabled, src/algorithms/ridgeSideClassify.js combines lightness, locally enhanced lightness, filtered greyscale, distance from fissures, coarse lightness and local smoothness. The distance term has weight 1.5. Two-cluster thresholding separates ridges and sides. Island reassignment and border smoothing refine the partition. Spine cores constrain smoothing. Without side analysis the non-fissure area is assigned to ridges. Each final pixel belongs to exactly one class.

## 4. Spines, widths and patch identity

The spine routines in js/algorithms trace interior paths, evaluate branches and handle exits at the image frame. Settings are in js/config/spine_settings.js. Polyline length L is the sum of Euclidean segment lengths divided by p. js/v53/network.js samples each line in equal intervals no longer than 0.025 cm. At each midpoint it interpolates the width map 2D / p, where D is the L2 distance transform of the final fissure mask with mask size 5.

The mean width is Σℓᵢwᵢ / Σℓᵢ over valid positive widths. The population SD uses the same length weights. CSV quantiles interpolate at cumulative weight centres. The fissure boundary estimate counts horizontal and vertical class transitions and subtracts (1 − 1/√2) per detected corner before dividing by p. It excludes the external frame. Edge density is boundary length / A, in cm/cm².

Inspection labels eight-connected final components per class. Fissures retain measured IDs, with a matching spine identifying the measurement when smoothing joins patches. Ridge length clips polylines at pixel boundaries and width averages twice the distance transform at in-patch vertices divided by p. Side dimensions are the long and short edges of the minimum-area rectangle around pixel centres. A single-pixel line can have zero short dimension. Enclosed ridges are components touching no frame edge.

## 5. Orientation and branching

For length-weighted local tangent angles θ measured from the horizontal over a 0.10 cm window, let Zₖ = Σℓᵢ exp(ikθᵢ) / Σℓᵢ, Rₖ = |Zₖ| and αₖ = arg(Zₖ) / k. Reversing a line leaves the even harmonics unchanged. The reported orientation vector σ is angular dispersion in degrees, (180/π)√(−2 ln R₂) / 2. It is undefined for R₂ ≤ 10⁻¹². The vertical ratio is the percentage of valid length within 45° of vertical.

Longitudinal requires R₂ ≥ 0.55 and |α₂| ≥ 60°. Tessellated requires R₂ < 0.55, R₄ ≥ 0.45 and |α₄| ≤ 22.5°. Other valid patterns are irregular. These rules depend on image orientation.

js/algorithms/vx_counting.js merges nearby attachments and pairs branch units greedily by increasing distance within 0.5 cm by default. Each pair counts once as X. Unpaired units count as V. Default branching intensity is (V + 2X) / L for each class with positive length. If the stored settings already include paired units in V, use V / L. Totals combine fissure and ridge classes.

## 6. Depth, volume and rugosity

js/v53/depth.js converts measured mm to cm and projects a reading onto its branch. The support extends up to 1 cm on each side, clipped at branch endpoints. Invalid depths, incompatible stored intervals and projections without positive width are excluded. D/W is the median of individual depth-to-local-width ratios. The measured percentage uses the union of intervals per branch.

On each interval of length ℓ, overlapping observations contribute arithmetic means of depth d, width w and each flank width b. Estimated volume sums ℓwd / 2 in cm³, assuming a triangular cross-section. Volume density divides this sum by A. For each flank the added surface is ℓ(√(b² + d²) − b). A normal transect estimates b. A failed transect can use projected side area S / (2L), recorded in the fallback count.

For summed excess E, estimated side surface is S + E, side ratio is (S + E) / S and rugosity RI = 1 + E / A. These require usable depth records and positive side area. Only measured intervals contribute excess. Sparse depth sampling can reduce the estimate. Two samples with different measurement coverage need particular care.

## 7. Data and quality control

Status ok indicates a usable measured network. zero_detected records no fissures, with the full area assigned to ridges. low_contrast flags images smaller than three pixels on either axis or with range below six in every RGB channel. mask_saturated flags a full fissure mask. incomplete indicates missing or inconsistent geometry. Review flagged rows separately. Undefined results are blank in CSV and N/A in Statistics.

js/v53/result.js builds the shared result row. The 70-column CSV stores Kernel_cm, Min_Area_cm2 and Min_Spine_cm. A .bark file is a ZIP containing image.png, optional mask and skeleton PNGs and session.json. The same settings appear in the summary and as slider_kernel, slider_area and the historical slider_width key for minimum spine length. Record source_version, analysis_version, method, spine_settings and the application commit for reproducibility.

## 8. Development and validation

Use Node 20, npm ci and npm run dev. Run npm test and npm run build before deployment. Vite builds relative URLs for GitHub Pages. src/main.js connects AppState, panels, dialogs and CanvasView. src/algorithms/analyzePicture.js captures run settings. The worker client routes jobs by ID to analysis.worker.js, which runs OpenCV.js. Release OpenCV matrices in finally blocks. Keep inspection masks separate from analysis state.

src/image/ImageLoader.js uses browser image decoding, UTIF, BMP fallback and a lazy heic-to 1.6.7 decoder for HEIC/HEIF where needed. The decoder uses libheif and is distributed under LGPL-3.0 at https://github.com/hoppergee/heic-to. The optional GitHub picker reads the main tree and retrieves the selected blob. Local analysis requires no image upload.

The GitHub picker assigns a rectified width of 10 cm to pictures with the _overlay suffix in test_images/ and its subfolders, including bundled copies. The initial scale is the decoded width in pixels divided by 10. Photos without this suffix require calibration. Local files, batch jobs and saved sessions retain their own scale handling.

The two tours in src/ui/demo.js load the bundled 35_2_CS_É (2) pair in an isolated frame with a separate worker. The rectification tour runs tick detection and offers eleven reviewed marks per ruler at 1 cm spacing. These coordinates and crop margins are specific to this photo. Recheck both before replacing the sample. The analysis tour runs the standard pipeline on the corresponding _overlay.png.

On small screens src/ui/mobile.js switches between the three panels while preserving canvas dimensions. CanvasView commits a tap on release. Pinching keeps the same image point under the moving midpoint, subject to zoom and pan bounds. View changes leave the analysis coordinates and calibration unchanged.

Use tests/v53 fixed geometry and CSV fixtures to check units, missing values, overlaps and legacy sessions. Verify new segmentation on independently annotated images across tones. Report mask agreement and sensitivity to calibration separately from agreement with the reference implementation.
