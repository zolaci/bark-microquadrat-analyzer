# Focused development replay

Run this manually from a checkout with dependencies installed and ImageMagick 6 on PATH. The normal tests and build require neither photos nor a fixture branch. Keep inputs, outputs, figures and any derived private material outside the checkout. The command checks all 21 SHA-256 values before analysis, even for a partial run. B029 is excluded.

Use a private directory containing the manifest and images directory from learn_images/focus-2027-01-02 at fixture commit e1d6b47020a544f3e3ed33863571a53ebd7d6332. Add the owner's exact twelve B JPEGs as images/Bxxx.jpg. Do not re-encode. A missing file is a failed replay. Do not publish the B files or attach them to a pull request.

Run the same driver against the main baseline and the candidate in separate checkouts. Copy only the driver to tools/ in the baseline checkout. Use a fresh private destination each time.

```sh
node tools/replay_focus.mjs /private/focus /private/results/main all
node tools/replay_focus.mjs /private/focus /private/results/candidate all
```

Selectors B, V and C run the respective group. The scale selector runs only the supplemental scale search. JSON records include native dimensions, input hash, settings, statuses, output hashes, and pattern polygons where applicable. A .mask is row-major uint8 with one byte per pixel. Compare the exact masks and bottom hashes for 4/a and the complete result and scale objects for 4/b. For C, the local sample plan provides fissure tone and sides where available. The pattern control uses its suggested target or lenticel, light tone and the whole field. These controls exercise both paths independently.

## Interpretation

The historical PDF documents c510017. The new paired baseline is 32c4450. Nominal width 10 cm is a replay convention. These are development cases and a selected set of probes, with no independent ecological labels. Human review remains mandatory.

* At the default settings, the added crosscut search requires a sparse, longitudinal partition. It checks troughs between two banks along a short range of directions and tests contact with a groove. The established minimum area and final bottom tracing still apply. The Light refinement requires a broad initial mask, widespread warmth and multiple elongated components with local yellow excess.
* The supplementary 4/b search is limited to low sampling density (2–5 pixels per nominal millimetre), whole-field light or both-tone searches for lenticels, transverse lenticels or mixed features. It tests high-contrast cores in recurring columns and checks for a persistent dark, neutral surround. Existing review examples, size limits, score filtering and duplicate suppression still apply. This can suppress true marks on locally bright bark. Every new proposal remains pending.
* An offline experiment tested adjacent, differently coloured regions enclosed by dark seams with two bright flanks. Closed synthetic faces were separable. An opening in the rim broke the pairing, and none of four tentative real face outlines matched the trial. A user choice about inferring incomplete boundaries would change the object definition. The experiment is excluded from production. The scale search, area transfer rules and UI are unchanged.

The selected transverse and oblique probes improved from 5 to 16 of 43. One additional negative probe fired. Light negative probes fell from 19 to 4 of 24, with a lost channel and longer gaps. The pattern checks improved from 11 to 54 of 91. Unmatched proposals in the small review zones increased from 19 to 31. Off-trunk checks are separate. These counts describe the selected checks only and do not estimate image-wide accuracy.
