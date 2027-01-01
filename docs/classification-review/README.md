# Bark Microquadrat Analyzer 1.0

## Classification review

**Decision. Keep channel refinement and the new surface targets optional.** Bright transverse features are much easier to recover on controlled backgrounds. In the 100-photo study, all three extra centre matches occurred in the 25 review cases. The other 75 photos had no gain on scored points and more proposals to inspect. Automatic counts still need review.

| Check | Baseline | Review build |
|---|---:|---:|
| Single dark marks, Both | 31/36 | 35/36 |
| Single bright marks, Both | 0/36 | 35/36 |
| Horizontal features, earlier study | 29/58 | 37/58 |
| Horizontal and diamond-like centres, 100 photos | 20/40 | 23/40 |
| Held-out horizontal centres | 1/10 | 1/10 |
| Held-out negative locations clear | 10/14 | 10/14 |
| Held-out pending proposals | 9,269 | 9,862 |

**Where to use the changes.** Try Light with Refine narrow channels for yellowish Ginkgo channels when ordinary Light colours most of the image. Check narrow bottoms separately from sides on chestnut. Use Plate for distinct plane-tree patches. Inspect the outline before accepting a diamond or horizontal identification. Oak fissures, spruce scales and protrusions remain unreliable.

### How to inspect the cases

Open [the viewer](index.html) from the review checkout. With the development server running, use `/docs/classification-review/index.html`. The standalone Atlas can also read a selected local `learn_images` directory. Its remote option requests the existing crops from the original upload. No third-party photos are included in this report or the viewer.

Each case shows the full crop, visual references, and two selectable analysis layers. Turn on repeated references, adjust opacity, or open a panel at full size. The run selectors show the method and build. For a like-for-like comparison choose the same method in both selectors where it exists. New modes have no historical equivalent. Dashed white paths mark possible bands or seams. They are excluded from scoring.

### Scope

All 30 earlier crops and all 100 supplied crops were available. The analysis used the full stored raster as rectified, at nominal width 10 cm. No physical depth was inferred. The scale cannot establish true dimensions. The two studies use different reference protocols. Neither estimates general accuracy. A pending proposal near a point can still be the wrong object, class or outline.

## What changed in 4/b

Texture grouping could finish the search before bright marks were examined. Both now retains grouped detections and checks the other contrast sign. Transverse mode searches the two signs separately. A short-axis contrast check suppresses one-sided flanks. On smooth fields, support on both sides can recover a broad, faint interior. Clear breaks keep adjacent marks separate. A bright supplement on a field of long transverse strips must satisfy the strip geometry.

### Controlled polarity tests

Each cell gives **centred / duplicate / spurious** responses for 36 marks of one sign in Both. A pair of off-centre responses on a single mark counts as one spurious primary and one duplicate. The isolated test uses a 4-pixel centre tolerance. The 72-mark grids use 6 pixels. Dark and Light alone were also tested.

| Fixture and target | Dark before | Bright before | Dark after | Bright after |
|---|---:|---:|---:|---:|
| Isolated ellipses, Transverse | 31 / 1 / 1 | 0 / 20 / 20 | 35 / 0 / 0 | 35 / 0 / 0 |
| Plain grid, Mixed | 36 / 0 / 0 | 36 / 0 / 0 | 36 / 0 / 0 | 36 / 0 / 0 |
| Grain grid, Mixed | 36 / 0 / 0 | 0 / 0 / 0 | 36 / 0 / 0 | 36 / 0 / 0 |
| Plain grid, Transverse | 36 / 0 / 0 | 0 / 24 / 24 | 36 / 0 / 0 | 36 / 0 / 0 |
| Grain grid, Transverse | 36 / 0 / 0 | 0 / 28 / 34 | 36 / 0 / 0 | 36 / 0 / 0 |

All 31 original dark successes survived. The missed ellipse of each sign had radii 50 and 3 pixels at contrast 30. Single-sign runs centred 35/36 isolated marks of the requested sign. On both grids the final Mixed, Lenticel and Transverse searches centred 36/36 of each requested sign and zero of the unrequested sign, with no duplicates or spurious primaries. Six end-to-end pairs stayed separate across gaps of 1, 4 and 8 pixels. The adjacent opposite-sign parallel bars also stayed separate.

### Reading a nearby centre

A centre can match even if an outline follows a small patch of shadow. The additional visual checks paired polygon centroids one-to-one within 2.5% of frame width. Intersection over union (IoU) divides shared area by the union of the two regions. The overlap test counts IoU of at least 0.50 across all reference regions, including misses. These visual estimates have one observer. They are exploratory and separate from the supplied centre annotations.

## External validation

### Earlier 30-photo study

The original 437 scored points were rechecked with the same per-case settings. Selected fissures and the six systematic grids use exact mask membership. Pattern locations use one-to-one centre matches within 2.5% width.

| Protocol | Baseline | Review build |
|---|---:|---:|
| Selected fissure points | 60/84 · 71.4% | 60/84 · 71.4% |
| Selected other points excluded | 82/84 · 97.6% | 82/84 · 97.6% |
| Grid fissure points | 18/29 · 62.1% | 18/29 · 62.1% |
| Grid other points excluded | 107/109 · 98.2% | 107/109 · 98.2% |
| Selected horizontal centres | 29/58 · 50.0% | 37/58 · 63.8% |
| Other selected centres | 2/73 · 2.7% | 3/73 · 4.1% |

Horizontal matches changed from 14 to 17 of 24 on Tc549, 2 to 2 of 5 on Tc55, 8 to 8 of 11 on Tf16 and 5 to 10 of 18 on V01d. Ten gains came with two losses, Tf16 point 10 and V01d point 5. Pending proposals across the ten pattern photographs rose from 324 to 497. V40b alone went from 14 to 28. Sparse reference points cannot determine how many extra proposals are real.

### Separate 100-photo study

The baseline reproduced the reference totals. Of 320 supplied points, 14 uncertain points were excluded. The other 306 comprise 222 mask checks and 84 pattern checks. One-to-one matching uses 2.5% width for positive pattern centres. A negative is clear if it has no proposal within that radius.

| Reference | All before | All after | Held out, both builds |
|---|---:|---:|---:|
| Fissure pixel | 59/140 | 59/140 | 54/120 |
| Fissure within 1% width | 74/140 | 74/140 | 67/120 |
| Non-fissure excluded | 69/82 | 69/82 | 58/69 |
| Horizontal centre | 8/23 | 10/23 | 1/10 |
| Diamond-like centre | 12/17 | 13/17 | No references |
| Negative clear | 35/44 | 35/44 | 10/14 |

Only P04 points 6 and 7 and P07 point 7 were gained. No previously matched standard point was lost. Pending proposals rose from 13,063 to 14,110. The held-out group has no diamond references and few positive horizontal points. It cannot validate diamond identification.

## Lenticels and protrusions

### Shape and boundary checks

Native contrast recovery follows connected pixels around the initial contour. The optional Diamond search looks for compact, contrasted cores. The final geometry classifier can still assign another shape. All 12 dark diamonds on the grain grid originally had matching centres but ellipse labels in Mixed. Following the change, 12/12 were labelled diamond. The bright diamonds also scored 12/12.

| Case and target | Proposals | Centre matches | IoU ≥ 0.50 | Diamond labels on matches |
|---|---:|---:|---:|---:|
| P03 baseline Mixed | 312 | 7/9 | 0/9 | 0/9 |
| P03 Diamond | 94 | 6/9 | 6/9 | 2/9 |
| P07 baseline Mixed | 348 | 6/8 | 0/8 | 0/8 |
| P07 Diamond | 245 | 7/8 | 7/8 | 2/8 |
| P04 baseline Mixed | 319 | 5/8 | 1/8 | — |
| P04 baseline Transverse | 57 | 7/8 | 5/8 | — |
| P04 updated Transverse | 121 | 8/8 | 4/8 | — |

**The two reference sets answer different questions.** On the extra P03 and P07 regions, 13/17 centres matched both before and after the target change. The new outlines overlapped better, but only 4/17 received the requested label. On the original 17 supplied diamond-like points, the dedicated target found just 6/17 compared with 13/17 for updated Mixed. Keep Mixed available and review outlines. P04 gained a centre in Transverse but lost one successful overlap and produced 64 extra proposals.

### Raised features and smooth controls

The Knob search can group adjacent light and shaded faces. The synthetic raised circle went from zero centred proposals to one, within one pixel of its true centre. The visible prickle-like silhouettes on Tc453 improved from 0/13 to 1/13 selected centres. Their biological identity and physical height are unverified. P05 went from 10 to 11 proposals. All six possible protrusions in its supplied annotations are uncertain and excluded.

P01 and T006 retained 6 and 157 Knob proposals respectively. The standard Mixed run left all six marked negative locations clear, yet returned 20 and 308 proposals across those crops. Neither sparse negative points nor the synthetic result supports automatic protrusion counts. A useful next test would pair verified protrusion outlines with complete smooth control regions under several lighting directions.

## Channels and sides in 4/a

**Default runs are unchanged.** Refine narrow channels is off initially. It tests short aligned gaps with continuous support on both sides, preserves channel pixels during side analysis, and adjusts wall assignment using local brightness. The minimum area is unchanged. For an extensive light mask, the optional filter uses yellow-brown contrast relative to the surrounding surface. For extensive reddish casts in Mixed it also requires a local shadow.

### Chestnut and Ginkgo

The following points were assessed separately from the supplied annotations. Each denominator covers only the additional visual marks for that class.

| Case and settings | Fissure | Side | Ridge | Fissure cover |
|---|---:|---:|---:|---:|
| T020 Mixed with sides | 4/6 | 3/7 | 7/8 | 2.96% |
| T020 same, refined | 4/6 | 7/7 | 6/8 | 2.96% |
| T022 Light | 8/8 | — | 1/6 | 87.36% |
| T022 Light, refined | 5/8 | — | 6/6 | 10.33% |

T020 has three uncertain points. Refinement captures shallow walls but loses one ridge point. T022 has two uncertain points. Light alone captures the yellowish channels by also selecting most of the ridges. Refinement excludes those six checked ridges at the cost of three channel misses. On the original T022 points, Mixed found 1/2 fissures and excluded 1/1 non-fissure. Refined Light found 2/2 and excluded 1/1.

### Oak, elm and red pine

- T042–T045 with Mixed missed all 8 marked oak fissure pixels and excluded all 4 non-fissure points, with or without refinement. The output needs manual checking.
- ROB-EL24 has only one confirmed non-fissure reference. Both settings exclude it. There are no confirmed positive points to score.
- ROB-RP14 retains 2/2 fissure hits and improves from 0/1 to 1/1 on exclusion. Fissure cover drops from 41.90% to 10.64%. Fragmentation increases from 7 to 22 patches.
- ROB-EL49 retains 1/2 supplied fissures and 1/1 exclusion. Extra checks stay at 2/7 fissure and 4/4 ridge, with one uncertain. Cover changes from 7.53% to 7.75%. There are 14 eight-connected components before and after. No distinct components merged. Real continuity gains remain unproven.

The gap fixture recovered 1/1 supported interruption, with 0/3 erroneous joins across an intact ridge, an intervening bright pixel or adjacent separate channels. No anatomical join rate can be inferred from that fixture.

## Optional surface targets

The user selects Stripe, Plate or Scale within 4/b. Smoothing windows are relative to the sampled frame. There is no physical size threshold that switches Plate to Scale. Boundary contacts are partial. These measurements do not feed the fissure mask, counts or ecological indices.

### Hornbeam stripes

Light is the first choice. Dark is also available. Direction is axial, with 90° vertical. Visible width averages each stripe's area divided by its length. Widths below are nominal. The independent light and dark fixture checks each found one stripe at 90° and rejected its opposite polarity.

| Case | Pending | Direction | Width, nominal mm | Cover |
|---|---:|---:|---:|---:|
| T026 | 1 | 90.52° | 0.98 | 0.15% |
| T027 | 11 | 88.24° | 2.84 | 14.03% |
| T028 | 3 | 90.06° | 2.59 | 1.95% |
| T029 | 11 | 92.04° | 2.42 | 7.10% |
| T030 | 9 | 85.62° | 2.87 | 6.72% |

T026 returned only a frame contact. P01 and T006 returned zero light stripes. Faint bands and edge responses need checking. There are no independent stripe width or direction measurements.

### Oriental plane and spruce

These are different search targets. The baseline uses Mixed because the optional targets did not exist. The table uses the additional visual outlines.

| Case | New target | Proposals | Partial | Centres before → after | IoU ≥ 0.50 before → after |
|---|---|---:|---:|---:|---:|
| T046 | Plate | 6 | 4 | 0 → 4 of 4 | 0 → 4 of 4 |
| T047 | Plate | 16 | 6 | 0 → 0 of 2 | 0 → 0 of 2 |
| T048 | Plate | 5 | 4 | 1 → 3 of 3 | 1 → 3 of 3 |
| T057 | Scale | 246 | 39 | 2 → 0 of 2 | 0 → 0 of 2 |
| T058 | Scale | 203 | 40 | 2 → 1 of 3 | 0 → 0 of 3 |

The separate-scale fixture retained both neighbours at two assumed widths. The real spruce results are poor. No outline reached half overlap. A stronger core filter reduced T006 scale proposals from 862 to 51 and P01 from 15 to 1 during development. Remaining fragmentation makes automated scale density unreliable. Prioritize visible seam tracing and fully annotated validation crops before using scale counts scientifically.

## Reproduction and safeguards

### Provenance and split

The [data notes](data/README.md) explain all fields. The inventory includes 100 supplied external photos, 30 earlier external photos, 29 learning images, 15 bundled examples and two controlled grids. All 176 source hashes and all 176 raster hashes were distinct. Three bundled raw rectification examples (S08, S11 and S13) were inventoried only. The classification battery used the 12 already rectified examples, including their corresponding prepared crops.

The 25 review cases were kept separate from the 75-case holdout. The 35 records with explicit tree identities have no tree in both groups. Exact hashes cannot rule out different photographs of the same unlabelled tree. The earlier study was already examined and serves as a historical comparison. No external crop was substituted.

### Builds and settings

| Snapshot | Purpose |
|---|---|
| 532df7f743e3231c0f7f3117c17ce66c69bf1334 | Supplied reference |
| a952811 | Pre-change rerun, same analyzer code |
| ce4efec | Both polarities and flank suppression |
| dbd513c | Contours, protrusions, optional channels |
| e5c7666 | Stripe, Plate, Scale and full 4/a comparison |
| e7d2989 | Aspect boundary, scale core and session checks |
| c547c2b | Restrict bright supplements in long-strip fields |
| dcec9e3 | Smooth cores and all 174 pattern settings |
| ad38e66 | Adjacent bars and 20 affected repeat runs |

The [run ledger](data/runs.csv) gives full commit hashes and settings. The 100-photo standard runs used Mixed fissure tone without sides, kernel 0.05 cm, minimum area 0.15 cm² and minimum line length 0.05 cm. Pattern analysis used Mixed, Both, sensitivity 50, zero axis tilt and margin, full frame and no examples. Earlier and bundled settings are recorded per case.

### Regression checks

All four principal stages covered both external sets, all 29 learning photos and 12 rectified bundled examples. Later commits repeated affected settings. The final 20 transverse runs reproduced their prior candidate lists exactly. The mixed-target Prunus example returned 7 proposals initially, 48 during development and 7 after the geometry fix.

Across 165 unchanged 4/a settings, available masks, lines, skeletons and native CSVs matched byte for byte at the three principal checkpoints. Node ran 348 tests with zero failures. The production build and Chromium checks passed for pattern review, combined analysis and batch processing at desktop and phone sizes. Archive and CSV tests cover new targets, older sessions, partial objects, mixed schemas and preserved 4/a masks. These browser checks used emulated phone layouts.
