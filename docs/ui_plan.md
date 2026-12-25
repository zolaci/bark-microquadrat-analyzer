# Interface plan

Work on main at fb60d34, which includes v53 and the Stage 4 overlay and batch work. Preserve the analysis, Python references, session and CSV formats.

1. Audit the handlers in src/main.js. Keep raw, pre-rectified, session and batch inputs on the left. Keep session, CSV, PNG and merge actions on the right. Move manual width to Rectification. Replace step navigation, image details and duplicate controls in index.html, src/ui/panels.js, src/ui/batch.js and src/styles.
2. Build the icon row in src/ui/topbar.js. Reuse the modal and translation infrastructure in src/ui/modals.js and src/i18n for help, bilingual draft methods, contact, version and copyable citation. Put editable citation text and the shared version under js/config.
3. Derive guidance from the real AppState modes in a pure helper. Route messages, engine status, progress and calibrated cursor coordinates to the first right panel.
4. Give src/image/CanvasView.js the full viewport, linked scrollbars, idle left drag and a final annotation pass shared by PNG export. Test the coordinate and scrollbar arithmetic separately.
5. Add click inspection in a UI-only helper using the worker's OpenCV for final mask components, ridge widths and side rectangles. Retain the dashed bounding box and spine marks. Reset transient selection on mode and analysis changes.
6. Replace public/favicon.svg and add a small PNG. Add Node tests for the UI contract and exercise the built app in Chromium. Record the audit, assumptions, checks and changed paths in docs/ui_report.md.
