# Bark Microquadrat Analyzer 1.0 · User manual

A microquadrat is a small, measured area of bark. Use 4/a. Fissure analysis to map cracks (fissures), raised strips (ridges) and sloping surfaces (sides). Use 4/b. Pattern analysis to count and describe individual features such as lenticels or knobs. Both tools use the same picture and scale. You can use either one on its own or save both sets of results in one .bark session.

Which part of the bark are you studying?

![4/a · Deep, dense fissures](../figures/deep.png)
![4/a · Tessellated bark](../figures/tessellated.png)
![4/b · Diamond-shaped lenticels](../figures/diamond.png)
![4/b · Knobby bark](../figures/knobby.png)
![4/a + 4/b · Combined bark](../figures/combined.png)

The sketches are from the author’s illustrated key (Jelkulcs v05). For continuous grooves start with 4/a. For separate surface features start with 4/b. On combined bark use both, in that order. The three play-button tours each let you practise one task without changing your photograph.

## 1. Try an example

On opening, read the privacy and citation notice. Agree opens the workspace. Agree and start a guided demo opens the demo chooser. Cancel goes back. Use Cite to copy the software reference when using the data.

Choose the play icon in the header to start one of three demos. Each demo uses a different bark photograph and runs in a separate workspace. On a phone, follow the moving circle and swipe right on the photo to open Workflow. You can also tap Show Workflow. Follow the highlighted controls and the instructions at the top. Choose × at any time, even while processing, to return to your work.

On a phone, the Rectification and Fissure analysis demos ask you to switch on the precision arrow. Hold your finger below the point you want. Slide until the small ring at the tip reaches the target, then lift. In Rectification the large glowing circle shows where to put your finger. The smaller circle marks the printed division. In Fissure analysis, aim at a coloured patch and lift to measure it. Tap the arrow icon again when prompted to return to direct touch.

Rectification opens demo/for_rectification.jpg. Find the reference scales on the two wide horizontal blue bands. The view leaves room beside the endpoints. Select the highlighted positions at 0, 50 and 100 mm from left to right along the upper scale. Finish the trace and choose Edit graduation marks.

Zoom in and check that each printed millimetre division has exactly one mark. Each scale needs 101 marks, including both endpoints numbered 0 and 100. Choose Load mm marks to restore a checked set that you can still edit.

In this demo, a red × flags an extra mark and a green + shows where a mark is missing. On a computer, right-click × to delete or click + to add. On a phone, pinch to zoom, choose Add or Delete under Mark modification and aim the arrow at the symbol. Check the positions and finish editing.

Choose Calibrate scale. Select mark 40 at 4 cm and mark 50 at 5 cm. These marks span 10 intervals of 1 mm each. Confirm a total distance of 1 cm. Lens distortion is usually smaller near the centre of the photo. Repeat these steps on the lower scale, again from left to right. Choose Rectify image, then Crop by margins. The suggested margins remove both bands.

Four supplier labels were removed from the scales in the demo JPEG. All four were outside the measured markings and the bark sample.

The Fissure analysis demo shows how to measure cracks. It opens demo/for_analysis.png, a rectified sample 10 cm wide. Choose Mixed for its dark and reddish-brown fissures. Review the three sliders and keep their default values. Leave side analysis off and run the analysis. Turn on the junction labels, select a coloured patch with the inspector and compare it with Statistics.

Pattern analysis opens demo/for_pattern_analysis.jpg, a rectified photo 10 cm wide. Look for long dark marks running across the trunk. Open 4/b. Pattern analysis and choose Run pattern analysis. Compare the yellow outlines with the marks. Do the outlines reach both ends? Does each one enclose a single mark? Choose Review to try correcting a suggestion, then Done. To skip this step, choose See results. Compare the count, density and cover in Statistics.

Each demo ends with the export tools and a link to free samples in test_images on GitHub.

To explore a saved result at your own pace, use the GitHub examples.

In Image loading, choose Load test images. Start in test_images, go up one folder and open tests / v53 / geometry.bark. This practice session already has a scale, coloured layers and depth readings. Choose the dotted patch icon and move across the coloured strips. Click a strip for its measurements. Press Esc to finish.

For your own measurements, use a photo without added outlines or coloured labels. Save your current work before opening another file.

## 2. Open a photo or resume work

On a phone, choose Workflow → Image loading → Take photo. Allow access to the camera. The app requests the rear camera and shows a live preview. It uses no microphone. Include the bark and both reference scales. Choose Capture photo, then check that the printed divisions are sharp. Retake lets you try again. Use photo opens the picture locally without a preset width. Close with × to keep your current work.

If the live preview is blocked in Chrome on Android, tap the site controls beside the address and check Permissions → Camera. Also check Android Settings → Apps → Chrome → Permissions → Camera. Allow access and choose Try again. If a browser cannot show a live preview, choose Use phone camera app. Depending on the phone, this can open a camera or a file chooser. You can also take a photo separately and choose Load image to select it from the gallery.

Use Rectification to calibrate a new photo before analysis. The app opens images up to 25 megapixels and analyzes up to 13 megapixels. If a capture is too large, use the standard camera resolution or crop the photo while keeping both scales in view.

For a field photo with reference scales, choose Load image or drop the file on the canvas. For a straightened photo with known width, choose Load rectified and enter the real width of the whole picture in centimetres. For example, enter 10 if the left and right edges are 10 cm apart. Skip the reference scale step.

Load .bark file restores the saved picture, scale and available results. You can also drop a .bark file on the canvas.

Load test images opens test_images on GitHub. The filename endings indicate the starting step. The list shows field photos (_rectification), 4/a (_fissure), 4/b (_pattern) and combined bark (_fissure+pattern). Rectified examples open at 10 cm. A photo still showing the measuring frame must be rectified first, including the 46 cm Quercus pubescens example. Loading leaves the Run button to you.

Try Prunus avium for transverse marks, Populus alba for diamond shapes and Tilia tomentosa or Fagus sylvatica for dense fields of small features. Try Light on the Ginkgo biloba sample. Saved sessions keep their own scale. For a local photo use Load rectified… and supply the actual width.

The demo folder has two rectified 10 cm examples, for_analysis.png and for_pattern_analysis.jpg. Calibrate for_rectification.jpg with both printed scales.

Local images stay in your browser. The GitHub option requests a file listing and downloads the chosen file. If GitHub cannot list files, the app offers examples included with this release.

PNG, JPEG, JFIF, TIFF, BMP, GIF, WebP, AVIF, HEIC and HEIF are supported. Use a single still image. For a multi-page TIFF only the first page is used. If a phone file will not open, export the original as a full-size PNG. Confirm its orientation before measuring.

## 3. Find your way around

On a phone, swipe left to move through Workflow → Image → Results and right to go back. A photo loaded in Workflow opens on Image. From the fitted photo, swipe right to return to Workflow for settings and analysis, or left to see layers, statistics and exports in Results. Use the bottom tabs while zoomed or using a tool. The three dots at the top open Help, Technical details, Bug report, Info and Cite.

Swipe left from Workflow to Image, even across a slider. The value stays the same. You can scroll vertically over the sliders too.

To change graduation sensitivity or an analysis setting, tap the value you want on the slider. You can also drag right, then move in either direction to fine-tune the value. To drag left from the start, hold the slider knob briefly before moving.

The bottom bar shows status and progress on every page. On Image, scroll below the photo to see View & Overlays and System & Processing. Both stay open while you work. Tap either shortcut in the bottom bar to reach that section. Tap it again to return to the image tools. Turn the phone sideways to put the controls beside the image.

The precision arrow is off by default. Tap the photo directly to select a point, or drag with one finger to pan a magnified image. To aim more precisely, tap the arrow icon between Patch inspector and the play icon. The button lights up. Touch the photo below your target. The ring at the tip of the long arrow appears well above your thumb. Slide your finger until the ring is over the target. Lift your finger to apply the action once. To cancel before lifting, place a second finger on the image. Tap the arrow icon again to turn it off.

To reach the bottom edge, start on the photo and slide your finger below it while watching the tip. An amber arrow means the point cannot be used. Move to a valid point before lifting. The arrow turns red when Delete is selected.

Spread two fingers to zoom in or pinch to zoom out. To pan with the arrow on, slide both fingers together. Fit restores the whole picture. For cropping or Box zoom, select the first corner and then the opposite corner. With the arrow on, aim and lift once per corner. With it off, you can also drag a rectangle.

To read coordinates, a depth or a junction, aim at the point and lift. Tap another point to clear the reading. Choose Remove reading and confirm to delete a displayed depth. In Patch inspector, hold and move the arrow to highlight a patch. Lift to see the measurements. Choose Done to leave the tool.

When tracing a reference scale, place each point in order and choose Finish trace at the end. Mark modification shows the number of detected marks. Zoom in to separate them. Choose Add and aim at the reference scale, or Delete and aim at an existing mark. Check the ring and the mark number before lifting to delete. The selected tool stays active for repeated edits. Choose Done, then Calibrate scale and select two different marks.

Expand or collapse a panel by clicking its heading. System & Processing shows readiness, the next action, the latest event and the pointer position. After calibration, X increases to the right and Y downwards from the picture’s top-left corner, in centimetres. Dashes mean no scale or a pointer outside the image. If startup fails, choose Retry.

Drag with the left button when no tool is active, or use the middle button. Drag either scrollbar or click its track to move a page. Turn the wheel to zoom around the pointer. The two magnifiers and the + and − keys change zoom by one step at the centre. Press Z and drag a box to enlarge a particular area. Press R to fit the picture and Esc to cancel a tool. Click the canvas first if you were typing.

## 4. Straighten a field photograph

Open Rectification. Choose Trace upper scale. Click along the upper reference scale in order, following any bend, then right-click to finish. Check that the numbered points follow the graduations. Adjust sensitivity and redraw if needed. Clear active scale lets you start that reference scale again.

On a sharp phone photo the detector may pick up the small millimetre divisions too. The numbers beside the marks show their order. Each gap must represent the same physical distance. For centimetre marks, trace across the long divisions where the shorter lines end. If there are still too many marks, tap a lower sensitivity and trace again. Check both scales for missing or extra marks before calibration.

Choose Edit graduation marks. Left-click to add a missing mark and right-click near a wrong one to remove it. Finish editing. Choose Calibrate scale and click two distinct marks with a known separation. Enter the distance in centimetres. Start numbering at 0. For the central 4 and 5 cm marks, enter 1. Repeat for the lower scale using Trace lower scale, following the same direction. Once both are calibrated, choose Rectify image. Check the green frame against the photograph.

Set image width is also available for an already straight picture. Changing the scale after analysis clears results when confirmed. Save a session first.

## 5. Crop and record the sample

In Cropping, draw a rectangle around the bark you want to keep. Alternatively, enter top and bottom margins in millimetres and apply them. Zero margins leave the image unchanged. A real crop clears reference marks and measurements after confirmation when needed. Undo last crop restores the preceding image, reference marks, analysis and depths. Save a .bark file to keep work on reference scales between visits. Exclude reference scales, labels and background. Crop before measuring because changing the picture clears results.

Choose Add metadata to record sample ID, species, circumference, diameter at breast height (DBH), bark thickness, orientation and comments. Follow the units beside the fields. Check orientation when importing older sessions.

Field practice for a repeatable comparison

Choose healthy, undamaged trees and dry, shaded surfaces with little epiphyte cover. Keep the camera square to a snug frame. Photograph a consistent area, for example 10 × 10 cm at breast height on north and south faces. Give the two photos the same tree ID and different orientations. Record diameter, height of the photo and site conditions. A pair of views represents one tree.

For fissured bark rest the gauge across the ridge tops. Record each fissure depth in millimetres from left to right along the upper edge, then repeat along the lower edge. Keep these two sequences separate for each face. Match each value to its location on the blue line in 4/a. Bark thickness is a separate measurement for metadata. If the gauge did not sit level or you cannot locate a reading, repeat or omit it. A photograph alone cannot establish depth.

## 6. Measure fissures and ridges

In 4/a. Fissure analysis choose the tone of the fissures, using Dark, Reddish-brown, Mixed or Light. Mixed finds dark and reddish-brown fissures together. Start with the defaults. Increase the structuring kernel to smooth small dark details. Increase minimum fissure area to discard small spots or Minimum line length to exclude short lines along fissure bottoms and ridge tops. Lower a threshold if real features disappear.

How to read the bark

Zoltán and Korda (2025) distinguish six main types for Central European woody plants. Scrolled bark peels and curls. Stringy bark hangs in longitudinal strips. Smooth bark can carry small lenticels or growth striations. Knobby bark has woody protrusions. In the diamond-shaped lenticel type, enlarged, often vertically split lenticels reach at least 1 cm in diameter. The cracks group includes scales, flakes or plates and fissured bark. A diamond outline in 4/b alone is insufficient to identify the bark type.

![Bark types with scales and trunk diameters. Zoltán and Korda (2025), Fig. 2, CC BY 4.0.](../figures/bark-types.jpg)

An elongated raised surface is a ridge. Deep transverse cracks can divide it into tiles. The sloping flanks between the raised surfaces and the fissure are sides. A ridge top and a fissure bottom are traced as lines in the photograph. A reticulate network can have crossing oblique fissures without true tiles. In the paper’s field convention, mean spacing above 2 cm indicates sparse fissuring and a ridge height above 2 cm indicates deep fissuring. Check these traits in the field. The automated direction classes describe a single quadrat.

![Tiles and longitudinal ridges with their sides and fissures. Zoltán and Korda (2025), Fig. 6, CC BY 4.0.](../figures/terminology.png)

Enable Side analysis to distinguish sides from ridges and support surface estimates. Click Run analysis. Keep a copy of your results before repeating the analysis because a new run replaces earlier readings. Changes to the sliders take effect on the next run. Statistics and saved results show the values used for the completed run.

Compare the colours with the bark. If no fissures were found, check the tone and crop. For low contrast, a completely filled mask or incomplete results, check the source, lighting and scale and rerun. Missing values appear as N/A or empty cells. A missing measurement is different from zero.

## 7. Inspect patches and add field depths

View & Overlays controls red fissures, green ridges, pink sides, blue fissure bottoms and orange ridge tops. Each line follows the estimated centre of a fissure or ridge. Actual depth must be measured on the tree. Show / Hide all switches the layers together. Turn on V / X segments to see branches and crossings. Hover near a junction to identify it.

Activate Patch inspector. Hover to highlight one connected patch and its fissure bottom or ridge top, when available. Click to read its class, number, area, width and length. Side measurements describe the rectangle that best fits the patch. Move away to clear the highlight. Click the icon again or press Esc to exit.

Measure depth on the tree first. Show fissure bottoms. Select Add fissure depth, click near the corresponding blue line and enter the measured depth in millimetres. Repeat at other measured locations. The marked intervals remain visible. Hover over one to read its depth. Right-click the marker and select the removal command to correct a mistake. Press Esc when finished.

The fissure statistics include sample details and settings, fissures, ridges, depth readings, side area and ecological indices. Check the measured length and the number of excluded readings before comparing samples. For estimates of extra surface area you need both sides and depth readings.

## 8. Count and measure bark features

Open a rectified photo with a known width. Open 4/b. Pattern analysis, leave Analysis area at Microquadrat and choose Run pattern analysis. This works independently of 4/a. You can start without adjusting settings or marking examples.

Combined bark retains earlier surface features after cracking develops. The paper also includes dual bark, where the base and upper trunk differ. Photograph those zones separately. A younger pattern often survives on a ridge, but inspect the actual surface before choosing the search area.

![Mature bark. Compare combined examples D and E. Zoltán and Korda (2025), Fig. 5, CC BY 4.0.](../figures/mature-bark.jpg)

Load a combined example, run 4/a and compare red fissures, pink sides and green ridges with the photograph. Then choose Continue to 4/b. The sample suggests a starting area and target. Change them if necessary before running 4/b.

For Betula pendula and Ulmus pumila try Reddish-brown (combined bark) with Side analysis. On birch check that the dark grey flanks, including the top edge, are separated from the white surface. Search Ridges only for Transverse lenticels. On elm look for fine vertical cracks that might be mistaken for lenticels.

For Broussonetia papyrifera try the same tone without sides. Choose Fissures only and Reddish-brown lenticels. This tests the hypothesis that these marks lie in the grooved zones of this photograph. The paper also describes smooth, patterned bark in this species. Check the classification on each specimen.

Turn on Analysed area to check the sampling surface. Counts use centres within the chosen class and margin. Only the overlap of outlines with that area contributes to cover. Clipped outlines are excluded from shape averages. Density uses that area, so record the area choice when comparing samples. Save a separate .bark file before changing the search area.

The search looks for repeating colour differences, textured patches, long transverse marks or local differences in brightness. Statistics shows the method used. Compare the yellow outlines with the bark, especially where features touch or meet the edge of the photo. The automatic results are ready to view or export. On a phone, open Results to see Statistics.

Count includes features whose centres fall inside the counting frame. Density gives the count for a standard area, such as 100 cm². Cover is the percentage of the frame occupied by outlines. A mark cut off by the photo edge can count and contribute visible area to cover. Only complete outlines contribute to size and shape summaries. Transverse means across the trunk, axial means along it and oblique means at an angle.

View & Overlays shows the layers for the current analysis. When both results are available, switch between 4/a and 4/b here. Toggle Detected features, Added features, Numbers or Rejected to check individual records. Analysed area shows the sampled region. Changing layer visibility leaves the measurements unchanged. A row of similar marks in one photo cannot establish that they form a continuous ring around the trunk.

## 9. Check and correct patterns

The yellow outlines show the features the search found. The results include these features automatically. You can change them in Review. Before comparing samples, check for missing features and shadows, and decide how to count touching pairs. Use the same rule throughout the study. If the search reaches the 1,000 feature limit, narrow the search or crop the sample before interpreting density.

Choose Review after a search. Patch inspector switches on with it. Hover over a feature or tap it to see its number, shape and measured dimensions. Use the inspector icon to hide or restore the measurement label while continuing to select features. With both analyses available, clicking outside the features can also inspect the underlying fissure, ridge or side.

You can also open Review directly with the Patch inspector icon after a pattern search.

Accept a real feature to turn it turquoise, or Reject a false detection to exclude it. Next moves to another feature. Accept all confirms every pending proposal after a warning. Check the entire image before using it. Choose Done to leave Review.

Check Type and Shape separately. A diamond describes an outline. Identifying a lenticel may require examining the tree. A frontal photo shows the footprint of a knob but cannot tell you its height.

Under Edit outline or delete, use Redraw to replace a poor boundary. If one outline encloses two features, choose Split and mark two points on a line between them. To combine fragments, choose Merge and select the second feature. Check the result because the new outline encloses the gap too.

For a missed feature, choose Add centre inside Review to record one count. To measure size and shape as well, choose Outline, mark at least three points around its boundary in order and choose Finish outline. Use one tool per feature to avoid double counting. These tools are available even if the search found no features.

On a repeat search an added centre keeps its ID and belongs to Added features. If the detector finds a matching outline around the mark, the dot moves to its area centroid. Otherwise the point remains a count without a size. Redraw it to supply your own boundary.

Open Advanced settings only when you need to adjust the search or measurement.

Sensitivity starts at 50. Raise it to find fainter marks, or lower it if the search picks up shadows. Target and Contrast let you narrow the search by type and by how light or dark the marks are. The default length range is 0.8–80 mm. Check these limits if small or long features are missing.

Trunk tilt sets the reference direction for orientation and row measurements. Leave it at 0° for an upright trunk. If the top leans 10° to the right, enter 10. For a lean to the left, enter −10. The compass direction in metadata records which side of the tree you photographed.

Counting margin starts at 0 mm for the full picture. A 5 mm margin moves the frame inward by 5 mm on each side. In a 10 × 10 cm picture the counting area then becomes 9 × 9 cm. Density uses this smaller area. Changes to tilt or margin update measurements immediately.

Use reviewed examples lets your decisions guide another search on this photo. Leave it on to favour features like those you accepted and reduce suggestions like those you rejected. It has no effect before you review any features. Run pattern analysis again to apply search changes. The new proposals replace pending ones and keep your accepted and rejected records.

Reject keeps a record as a possible example. Turn on Rejected in View & Overlays to revisit it. Delete removes a record. Undo reverses an edit. Clear patterns removes all pattern records and keeps fissure results. Save a copy of the session before clearing or trying a different approach.

## 10. Save, export or start again

Save .bark session keeps the image, scale, settings and results from both analyses, including the class masks, pattern outlines and review decisions. Reopening the file recalculates the pattern measurements from those records. Earlier sessions without a pattern summary still open. Keep the original photograph separately. Save canvas as PNG captures the current view, frame and visible overlays.

Export CSV saves one row per sample. You get fissure measurements after 4/a, pattern measurements after 4/b, or both sets of columns when both analyses are present. Switching overlays does not change the export. CSV merger combines compatible files and leaves unavailable fields blank.

Pattern columns include the analysis area, settings, counts, cover and shape measurements. Pattern_count includes pending and accepted observations. Pattern_reviewed_count counts accepted observations in the frame. For individual outlines and decisions, save the .bark session. A blank measurement is different from a measured zero.

Clear image empties the workspace. Save before clearing, replacing a picture or closing the tab.

## 11. Process several pictures together

Use rectified photographs of the same physical width. Give each a distinct name before the extension. Choose Open folder for batch analysis, select the folder or multiple images, enter the common width and check the preview. Choose a mode under Batch analysis before starting.

4/a. Fissure analysis runs the selected fissure tone, thresholds and side setting on each image.

4/b. Pattern analysis searches the microquadrat on each image. You can adjust Advanced settings before starting. This mode needs no fissure tone.

With 4/a + 4/b the app classifies each photo first. Choose Microquadrat, Ridges only or Fissures only. Results use that photo’s own mask. If no selected area remains inside the margin, that image is listed as unsaved and the batch continues. Group photos needing different tones or targets into separate runs.

Choose Run batch analysis below the settings. Each successfully processed image gets one .bark session and one CSV with a single data row. To inspect or change detections, open that image’s .bark file and choose Review. Decisions on one photo never train the detector for another. Crop individual images before batching and add individual metadata in the saved sessions.

With folder access, the app writes a .bark and CSV beside each image. Review the choice to skip existing pairs or process them again. A .bark.pending file marks an interrupted save. Check the original files before approving replacement of an incomplete pair. With file selection, save each ZIP download. Large batches pause between downloads. You can also download completed results while paused. Stop finishes the current file. Continue applies current settings to the remaining pictures. Stay on the page until the files are saved. Review warnings and failed files in the final summary.

## 12. Language, help and contact

A Hungarian browser opens the Hungarian interface. Switch languages with EN and HU. Help opens this manual. The book opens Technical details. Both have a section menu. The play icon starts a demo. Info shows the version, author and contact. Cite copies the software reference. Close a reading window with Close, Esc or a click outside.

The study describes twigs, young and mature bark in 115 Central European woody taxa. Its identification keys combine observed characters. This application measures selected traits within a photograph. Check developmental stage, habitat and additional field characters before identifying a species. The published figures are reproduced under https://creativecommons.org/licenses/by/4.0/

Zoltán, L. & Korda, M. (2025). A Novel System for the Characterization of Bark Macroscopic Morphology for Central European Woody Species. Forests 16(10), 1586. https://doi.org/10.3390/f16101586

Zoltán L., Szarvas G. (2027): Bark microquadrat analyzer 1.0.

Choose Bug Report in the top bar to open your default email app. Describe what happened and how to reproduce it. If you have an image open, choose Download .bark in the analyzer and attach the downloaded file to the email. It contains the image, measurements, metadata and notes. Check these before sending. You can also send the report without an attachment.
