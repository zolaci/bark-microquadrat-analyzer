# Focused bark regression cases

Historical report: January 1, 2027, 200 photos, analyzer commit `c510017ad56426287596cbcec941ab5b9d87ad78`. It documents the historical optional refinement, not a feature in the current UI. One case outside this subset (V023) reused an original image from the earlier Codex trial under a different crop. This directory is a targeted development set, not an independent test set or ground truth.

- **4/a transverse fissures:** B025, B026, B027, B028, B030, B031, B057, B060, B061. B029 is intentionally excluded.
- **4/a Light:** B035, B039, B040 (ginkgo).
- **4/b pattern recall:** V051–V055 and V071–V074. Verify morphology first; historical target settings in the manifest are not labels.
- **4/b patch/scale contrast:** distinguish structurally distinct patches of substantially different tones without treating tone alone as proof of a plate or scale. No additional image IDs were designated for this point.

## Image provenance

The nine images under `images/` are center crops from **Truong Hoang, Vinh (2020), BarkVN-50, Mendeley Data, V1, https://doi.org/10.17632/gbt4tdmttn.1** ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). See `manifest.json` for the exact archive member, crop geometry, and SHA-256 of each original and each analyzer input. The image license applies independently of the application’s licensing.

The twelve B cases come from **Matic Švab, Computer-vision-based tree trunk recognition (2014), University of Ljubljana, ViCoS [TRUNK12](https://www.vicos.si/resources/trunk12/)**. The source offers downloads but does not state image redistribution terms, so those photos are not committed. The manifest identifies the official ZIP and all exact members and crop coordinates (left, top, right, bottom); the inputs were 768×768. For exact historical input bytes, extract `input/Bxxx.jpg` from the owner’s private replay ZIP or use the owner-provided selected-image ZIP, and verify against `input_sha256`. Keep the B images out of Git, and do not silently substitute a different crop when verifying parity.
