# Release 1.0 verification

This records the changes since commit `75bb930` using the issue IDs from the code review. The application version remains 1.0. New classifications use method revision `1.0-r2`. When combining measurements across a study, check the CSV field `Segmentation_Version` and preserve the original sessions.

## Repeating the checks

Use Node 24, run `npm ci`, `npm test` and `npm run build`, then serve the production build with `npm run preview`. The automated tests include the following files.

- [Reliability](../tests/reliability.test.js) covers the four-region image, colour linking, score ties, work limits, calibration geometry, reading selection, patch caching and batch retries.
- [Measurements and sessions](../tests/v53.test.js) covers historical inputs, depth integration, invalid archives, OpenCV clustering and export consistency.
- [Batch output](../tests/v50_batch.test.js), [image formats](../tests/io_and_formats.test.js) and [worker recovery](../tests/workerClient.test.js) cover simulated write failures, image orientation and worker timeouts.

## Desktop and phone checks

With Python Playwright installed and Chromium on the system path, run these checks against the production preview on localhost.

- [Calibration and saved sessions](../tools/check_calibration.py) with `python tools/check_calibration.py http://localhost:4173/` checks mark placement after scrolling, duplicate clicks, resuming a trace after box zoom or reloading a session, clearing the lower scale and setting the width before 4/b.
- [Live camera](../tools/check_camera.py) with `python tools/check_camera.py http://localhost:4173/` uses Chromium’s simulated camera. It checks video-only access, permission denial and retry, cleanup after cancellation or a late response, capture, review, retake, video-frame fallback and preservation of the session until acceptance. It then uses the 3060 × 4080 reference photo as a camera frame in an emulated Pixel 7 viewport to check portrait framing.
- [Phone controls](../tools/check_mobile.py) with `python tools/check_mobile.py http://localhost:4173/` exercises taps and swipes across all four settings, the native camera picker, cancellation, one-finger aiming, direct touch, pinching, calibration, rectification, patch and depth tools, crop, box zoom and rotation. It supplies a fixture to the file chooser and checks the exported session after edits.
- [Guided demos](../tools/check_demo.py) with `python tools/check_demo.py http://localhost:4173/` exercises all four tours on desktop and a touch viewport. It checks the bundled files against the originals in `demo` and `test_images`, swipe navigation, canceling and retrying an arrow selection, editing graduation marks, calibration, cropping and analysis. It opens the exported .bark archives to verify the source name, image dimensions and 10 cm width, then checks that the original session survives each tour.

The [pattern checks](../tools/check_patterns.py) use Playwright’s Pixel 5 and iPhone 13 profiles. Install the matching engines with `python -m pip install playwright==1.62.0` and `python -m playwright install --with-deps chromium webkit`. Run both cases against the preview.

```sh
python tools/check_patterns.py http://localhost:4173/ --phone chromium
python tools/check_patterns.py http://localhost:4173/ --phone webkit
python tools/check_batches.py http://localhost:4173/ --phone chromium
python tools/check_batches.py http://localhost:4173/ --phone webkit
```

These checks cover the bundled sample list, opening samples without starting a search, review and manual corrections, ridge sampling, adaptive CSV export, session restoration and the guided pattern demo. They also check for clipped controls after viewport rotation.

The [batch checks](../tools/check_batches.py) use the multiple-file picker and inspect the resulting ZIPs for 4/a, 4/b, combined microquadrat and combined ridge runs. They also pause and resume a batch, reopen a saved session, and compare the exported CSV with the original batch row.

Use a physical device over HTTPS to check camera permissions, the rear camera or system picker, photo orientation and available memory. Cancel a capture with a session open, then accept a fresh photo. Verify that only accepting a new photo replaces the session and that the photo has no preset scale.

Check the phone tabs in order from left to right (Workflow → Image → Results). Loading a photo should open Image. Swipe right on the fitted photo to return to Workflow. Swipe left across each slider and verify that Image opens with the setting unchanged. Test a tap, a rightward drag followed by a reversal, and a brief hold on the knob followed by a leftward drag. Each should adjust the setting and leave Workflow open. Check that vertical scrolling preserves the value. Swipe left twice from Workflow to reach Results.

Activate the arrow and check that its tip remains visible above your thumb as you move it to each image edge. Check that lifting makes a single selection and that adding a second finger cancels it. Switch the arrow off and check direct taps and panning.

## Native browser checks

The [compatibility workflow](../.github/workflows/browser-checks.yml) runs [the WebDriver checks](../tools/check_browsers.py) against a local production build on each runner. To repeat them, install Python 3.12 and Selenium with `python -m pip install selenium==4.55.0`. Run the following command for an installed browser with its matching WebDriver available.

| Browser | Command | Hosted runner |
| --- | --- | --- |
| Firefox | `python tools/check_browsers.py firefox` | Ubuntu |
| Microsoft Edge | `python tools/check_browsers.py edge` | Windows |
| Safari | `python tools/check_browsers.py safari` | macOS with Safari remote automation enabled |

The checks open a saved sample with two depth readings, verify a PNG export, run 4/b, add a centre and reopen the saved session. They compare all 67 fissure columns with the original export and check the feature count and accepted total in the combined CSV. They also import an image, set its width, run mixed-tone classification with side analysis and complete all four guided demos. The original workspace must remain intact after each tour. A narrow-window check then exercises the arrow, camera input, status and overlay controls before restoring the desktop layout.

The tests supply a File object and capture export bytes at the download link. Operating system file pickers, save dialogs and physical touchscreens require separate testing. The desktop Safari check uses Apple's SafariDriver and does not cover iOS.

## Review checklist

| Issues | What to check | Expected behaviour |
| --- | --- | --- |
| R01, R02 | Analyze the same 10 cm photograph several times with Mixed tone. Repeat with sides enabled. Compare a five-photo batch with a batch containing only its last three photos. | Each image starts with seed 0. Both clustering calls use count and tolerance limits. The same image and settings give the same row and masks regardless of preceding photos. |
| R15, R24 | Run the synthetic four-region case in a fresh process. Close the gaps between four colour patches in several directions. | All four regions survive memory growth. A connection in one direction cannot seed another direction. |
| R03, R07, R11 | Open geometry.bark, apply zero margins, crop 1 mm and undo. Save and reopen a partially traced photograph. | Zero margins preserve the analysis. Undo restores both depth readings. Cropping clears obsolete reference coordinates. Saved calibration work can be resumed. |
| R04, R08, R10 | Switch images during delayed crop conversion. Change metadata during analysis. Try a session with an unreadable mask. | The latest image stays active, both exports reflect the edit and failed loads release temporary image URLs. |
| R05, R19 | Try equal base names, a missing or empty CSV, and an interrupted folder write. Check which preview controls are available. | Duplicate names block the queue. Incomplete pairs need approval to replace. The preview keeps per-photo edits disabled. |
| R06, R23 | Remove side and ridge masks from a session with sides enabled. Change junction totals or repeat an ID. Compare saved and reopened overlays. | Ambiguous data is flagged. Current sessions preserve exact line rasters. Older sessions can reconstruct a missing display layer from saved paths. |
| R09 | Interrupt the worker during the first of two batch images, retry and continue. | Both images are saved. A late message from the previous worker cannot complete a new job. |
| R12, R20 | Check invalid widths, crossed scales and excessive map sizes. Pause a ZIP batch. | Invalid inputs stop before expensive processing. The user can download completed files and continue with the remaining pictures. |
| R13, R14 | Decode an asymmetric TIFF in each orientation. Enter 12,5 cm in the Hungarian circumference field. | Pixel order matches the TIFF tag. Diameter displays as 3.98 cm and the CSV circumference is 12.5 cm. |
| R16, R17, R18 | Select the 7 mm anchor where it overlaps a 4 mm interval. Tab through a phone dialog. Hide all layers. | The 4 mm reading remains after deleting the 7 mm reading. Focus stays out of the phone status bar. V and X labels disappear. |
| R21, R22 | Build a clean checkout. Exercise the demo picker without native dialog support. | Deployment builds from source after tests. The picker remains usable with the fallback. |

## Results and interpretation

Five rectified sample images at 10 cm width were processed with Mixed tone and default thresholds, once with side analysis off and once on. Across the ten runs, all 30 classification masks matched their Node reference pixel for pixel. In that earlier build, opening the saved sessions preserved all 70 original CSV fields and the image and class layers. For the three photographs common to the two batch runs, zero CSV fields and zero fissure pixels differed.

The threshold selection benchmark used a 1,225 × 1,211 score map derived from the mixed-tone fissure mask of `35_2_CS_É (2)_overlay.png` with sides enabled. Gaussian blur had a standard deviation of 5 pixels. The target was the number of foreground pixels. After warm-up, the two implementations ran in alternating order for ten repetitions, checking the output masks each time.

| Eligible pixels | Median CPU time with sorting | Median CPU time with partial selection |
| --- | ---: | ---: |
| All | 143.9 ms | 43.2 ms |
| Every fifth pixel excluded | 115.6 ms | 24.3 ms |

These times cover only threshold selection. They depend on the machine and score distribution. The checks establish repeatability for the tested inputs. Assessing ecological accuracy requires independent field measurements or annotated photographs.
