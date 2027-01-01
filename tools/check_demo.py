"""Run all guided demos against a local build with Python Playwright and Chromium.

Usage: python tools/check_demo.py http://localhost:5173/
"""

import json
from pathlib import Path
import re
import shutil
import sys
import zipfile

from playwright.sync_api import sync_playwright


def exercise(browser, url, mobile):
    page = browser.new_page(
        viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 940},
        locale="hu-HU" if mobile else "en-US",
        has_touch=mobile,
        is_mobile=mobile,
    )
    errors = []
    samples = []
    page.on("response", lambda r: samples.append(r.url) if r.ok and r.request.resource_type == "fetch" else None)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(20000)
    page.goto(url)
    assert page.inner_text("#welcome-agree") == ("Elfogadom" if mobile else "Agree")
    assert "1.0" in page.inner_text(".welcome .modal-header")
    assert "53" not in page.inner_text(".welcome blockquote")
    page.click("#welcome-demo")
    page.locator("[data-demo=analysis]").wait_for()
    page.click("#demo-exit")
    page.locator("#demo-dialog").wait_for(state="detached")
    page.wait_for_function(
        "label => document.querySelector('#opencv-status-text').textContent === label",
        arg="Kész" if mobile else "Ready",
    )
    session = Path(__file__).resolve().parents[1] / "tests/v53/geometry.bark"
    page.set_input_files("#file-input-session", session)
    page.wait_for_function("!document.querySelector('#tool-inspect').disabled")

    def activate(selector, root=page):
        control = root.locator(selector)
        if mobile:
            control.tap(timeout=90000)
        else:
            control.click(timeout=90000)

    if mobile:
        assert page.is_visible("#swipe-hint")
        # Use the canvas controls, then confirm Results shows the same state.
        assert page.is_visible("#canvas-actions #next-step")
        assert page.is_visible("#canvas-actions #toggle-fissures")
        page.tap("#phone-overlays")
        page.tap("#phone-details #toggle-fissures")
        assert page.is_visible("#canvas-actions #next-step")
        page.tap("#phone-overlays")
        for tab in ["results", "workflow", "image"]:
            page.tap(f"#phone-nav [data-page={tab}]")
            assert page.is_visible("#phone-status #opencv-status-text")
            page.tap("#phone-status")
            assert page.is_visible("#phone-details #next-step")
            page.tap("#phone-status")
            if tab == "results":
                assert not page.is_checked("#right-panel #toggle-fissures")
                page.tap("#toggle-fissures")
        page.tap("#phone-overlays")
        assert page.is_checked("#phone-details #toggle-fissures")
        page.tap("#phone-overlays")
    original = page.locator("#stats-content").text_content()

    def start(kind):
        activate("#tool-demo")
        activate(f'[data-demo="{kind}"]')
        page.locator("#demo-workspace.ready").wait_for()
        return page.frame_locator("#demo-workspace")

    client = page.context.new_cdp_session(page) if mobile else None

    def introduction(frame):
        photo = frame.locator("#main-canvas")
        dimensions = photo.evaluate("el => [el.ownerDocument.documentElement.dataset.page, el.width, el.height]")
        assert dimensions[0] == "image" and all(dimensions[1:])
        assert frame.locator('[data-section="analysis"] .section-header').get_attribute("aria-expanded") == "false"
        if not mobile:
            activate("#demo-next")
            return
        cue = frame.locator(".swipe-example")
        cue.wait_for()
        assert frame.locator("#phone-nav").is_visible()
        # Real touch events traverse the iframe and the normal navigation handler.
        bounds = cue.bounding_box()
        for x in [0.2, 0.4, 0.6, 0.8]:
            client.send("Input.dispatchTouchEvent", {
                "type": "touchStart" if x == 0.2 else "touchMove",
                "touchPoints": [{"x": bounds["x"] + x * bounds["width"],
                                 "y": bounds["y"] + bounds["height"] / 2}],
            })
        client.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        cue.wait_for(state="detached")
        assert frame.locator("html").get_attribute("data-page") == "workflow"
        assert not frame.locator("#phone-nav").is_visible()

    def aim(frame, selector="#main-canvas", cancel=False, count=None):
        if not mobile:
            activate(selector, frame)
            return
        # A demo disc marks where to place the finger. For free editing
        # and inspection put the *tip* at the centre of the photo.
        box = frame.locator(selector).bounding_box()
        x = box["x"] + box["width"] / 2
        y = box["y"] + box["height"] / 2
        if selector == "#main-canvas":
            y += min(148, max(80, int(0.46 * box["height"] + 0.5)))
        for action, dx, dy in [("touchStart", -10, -12), ("touchMove", 0, 0)]:
            client.send("Input.dispatchTouchEvent", {
                "type": action, "touchPoints": [{"x": x + dx, "y": y + dy}],
            })
            assert frame.locator("#pointer-tip").is_visible()
        if count:
            assert frame.locator("#mark-count").inner_text() == count
        client.send("Input.dispatchTouchEvent", {
            "type": "touchCancel" if cancel else "touchEnd", "touchPoints": [],
        })
        assert frame.locator("#pointer-tip").is_hidden()
        if cancel:
            assert frame.locator(selector).is_visible()

    def pan_guided(frame, pin):
        # Translate both contacts equally. The current guide must follow
        # the image without advancing the step or adding a graduation.
        bounds = frame.locator("#main-canvas").bounding_box()
        x = bounds["x"] + bounds["width"] / 2
        y = bounds["y"] + bounds["height"] / 2
        for direction in (1, -1):
            before = frame.locator(pin).bounding_box()
            for step in (0, 1, 2):
                client.send("Input.dispatchTouchEvent", {
                    "type": "touchStart" if step == 0 else "touchMove",
                    "touchPoints": [{"id": i, "x": x + offset + direction * 18 * step,
                                     "y": y + direction * 11 * step}
                                    for i, offset in enumerate((-45, 45))],
                })
            client.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            after = frame.locator(pin).bounding_box()
            assert abs(after["x"] - before["x"] - direction * 36) < 2, (before, after)
            assert abs(after["y"] - before["y"] - direction * 22) < 2, (before, after)

    def toggle_arrow(frame, enabled):
        if mobile:
            activate("#tool-pointer", frame)
            assert frame.locator("#tool-pointer").get_attribute("aria-pressed") == str(enabled).lower()

    def check_mark_count(frame, expected):
        label = frame.locator("#mark-count" if mobile else "#demo-edited").inner_text()
        assert re.match(rf"{expected}\b", label), label

    def restored():
        page.locator("#demo-dialog").wait_for(state="detached")
        assert page.locator("#stats-content").text_content() == original
        assert page.locator("#tool-inspect").is_enabled()

    def exports(frame, analyzed, patterns=False):
        frame.locator("#export-controls.demo-target").wait_for()
        assert frame.locator('[data-section="analysis"] .section-header').get_attribute("aria-expanded") == "false"
        assert frame.locator("#btn-export-csv-panel").is_enabled() == (analyzed or patterns)
        assert frame.locator("#btn-export-csv-panel").is_visible() == (analyzed or patterns)
        for button in ("#btn-export-session", "#btn-export-canvas"):
            assert frame.locator(button).is_enabled()
        assert not page.locator(".demo-coach a").count()
        message = page.locator(".demo-coach p").inner_text()
        assert ("Tesztképek betöltése" if mobile else "Load test image(s)") in message
        # Check the actual working image and scale saved by each independent tour.
        with page.expect_download() as save:
            activate("#btn-export-session", frame)
        with zipfile.ZipFile(save.value.path()) as archive:
            data = json.loads(archive.read("session.json"))
            with archive.open("image.png") as picture:
                header = picture.read(24)
        width = int.from_bytes(header[16:20], "big")
        height = int.from_bytes(header[20:24], "big")
        assert abs(width / data["current_pxcm"] - 10) < 0.01
        if patterns and analyzed:
            assert data["original_path"] == "for_combined_analysis.jpg"
            assert data["analyze_sides"] and data["fissure_tone"] == "Reddish-brown"
            pattern = data["pattern_analysis"]
            assert pattern["run"]["found"] > 0
            assert pattern["settings"]["area"] == "ridge"
            assert pattern["settings"]["target"] == "acrossLenticel"
            area = data["pattern_summary"]["Pattern_areaCm2"]
            assert abs(area - data["summary"]["Ridge_Area_cm2"]) < 1e-6
        elif patterns:
            assert data["original_path"] == "for_pattern_analysis.jpg"
            assert (width, height) == (820, 820)
            assert data["pattern_analysis"]["run"]["found"] > 0
            assert frame.locator("#btn-export-csv-panel").is_enabled()
        elif analyzed:
            assert data["original_path"] == "for_analysis.png"
            assert data["analyze_sides"]
            assert (width, height) == (1225, 1211)
        else:
            assert data["original_path"] == "for_rectification.jpg"
            # Replacing the 5 cm mark by hand can shift the result slightly.
            assert abs(width - 1432) <= 2 and abs(height - 1403) <= 2, (width, height)

    frame = start("rectification")
    introduction(frame)
    for line in range(2):
        assert frame.locator("#btn-rect-draw-line.demo-target").is_visible()
        assert frame.locator("#btn-clear-image").evaluate("el => !!el.closest('[inert]')")
        activate("#btn-rect-draw-line", frame)
        if not line:
            toggle_arrow(frame, True)
        for mm in [0, 50, 100]:
            pin = f'#demo-pin[value="{mm}"]'
            assert frame.locator(pin).evaluate("""el => {
                const r = el.getBoundingClientRect(), canvas = el.parentElement.getBoundingClientRect();
                return r.left >= canvas.left + 30 && r.right <= canvas.right - 30 &&
                       r.top >= canvas.top && r.bottom <= canvas.bottom;
            }"""), (line, mm)
            if mobile and mm == 0:
                pan_guided(frame, pin)
                aim(frame, pin, cancel=True)
            aim(frame, pin)
        activate("#demo-next")  # Finish trace
        activate("#btn-rect-edit-points", frame)
        # The real detector should see all the printed millimetre divisions.
        # Shadows near the right edge can produce extra detections.
        assert frame.locator(".demo-correction.add").count() == 0
        activate("#demo-checked", frame)
        assert frame.locator(".demo-correction").count() == 0
        check_mark_count(frame, 101)
        assert frame.locator("#demo-edited").is_enabled()
        # The tour centres the view at 5 cm. Remove and replace this mark.
        if mobile:
            assert frame.locator("#touch-mark-add").get_attribute("aria-pressed") == "true"
            activate("#touch-mark-delete", frame)
            assert frame.locator("#touch-mark-delete").get_attribute("aria-pressed") == "true"
            # A pinch while Delete is selected must not remove a mark.
            bounds = frame.locator("#main-canvas").bounding_box()
            x = bounds["x"] + bounds["width"] / 2
            y = bounds["y"] + bounds["height"] / 2
            for dx in (20, 35, 55, 80):
                client.send("Input.dispatchTouchEvent", {
                    "type": "touchStart" if dx == 20 else "touchMove",
                    "touchPoints": [{"x": x + side * dx, "y": y} for side in (-1, 1)],
                })
            client.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            check_mark_count(frame, 101)
            aim(frame, count="101")
            activate("#touch-mark-add", frame)
        else:
            frame.locator("#main-canvas").click(button="right")
        check_mark_count(frame, 100)
        assert frame.locator(".demo-correction.add").count() == 1
        assert frame.locator("#demo-edited").is_disabled()
        aim(frame, count="100")
        check_mark_count(frame, 101)
        assert frame.locator(".demo-correction").count() == 0
        assert frame.locator("#demo-edited").is_enabled()
        activate("#demo-edited", frame)
        activate("#btn-rect-calibrate", frame)
        for mm in [40, 50]:
            aim(frame, f'#demo-pin[value="{mm}"]')
        # Ten millimetre intervals are one centimetre.
        assert frame.locator("#modal-calib-input[readonly]").input_value() == "1"
        prompt = frame.locator(".modal-body:has(#modal-calib-input) .info-placeholder").inner_text()
        assert re.search(r"\b10\b", prompt), prompt
        activate("#modal-calib-ok", frame)
    toggle_arrow(frame, False)
    if mobile:
        assert frame.locator("html").get_attribute("data-page") == "workflow"
    activate("#btn-rect-execute", frame)
    activate("#demo-next")
    assert frame.locator("#input-crop-top").input_value() == "29"
    assert frame.locator("#input-crop-bottom").input_value() == "13"
    assert all(value in page.locator(".demo-coach").inner_text() for value in ("29 mm", "13 mm"))
    activate("#btn-crop-margins", frame)
    page.locator("#demo-next").wait_for()
    assert frame.locator("#btn-crop-undo").is_enabled()
    activate("#demo-next")
    exports(frame, False)
    activate("#demo-next")
    restored()

    for interrupt in [True, False]:
        frame = start("analysis")
        introduction(frame)
        frame.locator("#select-fissure-tone").select_option("Mixed (Dark & Reddish-brown)")
        sliders = frame.locator("#default-parameters.demo-target input")
        sliders.first.wait_for()
        assert sliders.evaluate_all("els => els.map(el => Number(el.value))") == [0.05, 0.15, 0.05]
        if mobile:
            assert frame.locator("#default-parameters.demo-target .slider-track input:disabled").count() == 3
            page.locator("#demo-next").wait_for()
            label = frame.locator('label[for="slider-kernel"]')
            assert label.evaluate("el => el.getBoundingClientRect().top >= 0")
        assert not frame.locator("#check-analyze-sides").is_checked()
        activate("#demo-next")
        activate(".demo-target #check-analyze-sides", frame)
        assert frame.locator("#check-analyze-sides").is_checked()
        activate("#btn-run-analysis", frame)
        if interrupt:
            activate("#demo-exit")
        else:
            activate("#demo-next")
            activate("#toggle-vx", frame)
            activate("#tool-inspect", frame)
            toggle_arrow(frame, True)
            aim(frame)
            page.locator("#demo-next").wait_for()
            assert "cm²" in page.locator(".demo-coach").inner_text()
            activate("#demo-next")
            toggle_arrow(frame, False)
            if mobile:
                assert frame.locator("html").get_attribute("data-page") == "results"
            assert "for_analysis.png" in frame.locator("#stats-content").text_content()
            activate("#demo-next")
            exports(frame, True)
            activate("#demo-next")
        restored()
    for review in (False, True):
        frame = start("pattern")
        introduction(frame)
        activate("#pattern-header.demo-target", frame)
        activate("#btn-run-pattern.demo-target", frame)
        activate("#demo-next")
        frame.locator("#tool-inspect.demo-target").wait_for()
        if review:
            activate("#tool-inspect", frame)
            frame.locator("#pattern-review.demo-target").wait_for()
            activate("#pattern-accept", frame)
            activate("#pattern-done", frame)
        else:
            activate("#demo-next")
        assert "100 cm²" in frame.locator("#pattern-stats.demo-target").inner_text()
        activate("#demo-next")
        exports(frame, False, patterns=True)
        activate("#demo-next")
        restored()
    frame = start("combined")
    introduction(frame)
    frame.locator("#select-fissure-tone").select_option("Reddish-brown")
    activate("#demo-next")
    activate(".demo-target #check-analyze-sides", frame)
    activate("#btn-run-analysis", frame)
    activate("#demo-next")
    activate("#pattern-header.demo-target", frame)
    frame.locator(".demo-target #pattern-area").select_option("ridge")
    frame.locator(".demo-target #pattern-target").select_option("acrossLenticel")
    activate("#btn-run-pattern.demo-target", frame)
    activate("#demo-next")
    frame.locator("#tool-inspect.demo-target").wait_for()
    activate("#demo-next")
    assert "100 cm²" in frame.locator("#pattern-stats.demo-target").inner_text()
    activate("#demo-next")
    exports(frame, True, patterns=True)
    activate("#demo-next")
    restored()
    for name in ("demo/for_rectification.jpg", "demo/for_analysis.png", "demo/for_pattern_analysis.jpg",
                 "demo/for_combined_analysis.jpg"):
        sample = Path(__file__).resolve().parents[1] / name
        urls = {url for url in samples if "/" + sample.stem.split()[0] in url}
        assert len(urls) == 1, samples
        assert page.request.get(urls.pop()).body() == sample.read_bytes()
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
        for phone in (False, True):
            exercise(browser, sys.argv[1], phone)
            print("Phone" if phone else "Desktop", "demo checks passed")
        browser.close()
