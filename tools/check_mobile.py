"""Exercise the phone controls using real touch events in Chromium.

Usage: python tools/check_mobile.py http://localhost:4173/
The OS camera is simulated by supplying the photo to its native file chooser.
"""
import io
import json
from pathlib import Path
import shutil
import sys
import zipfile

from playwright.sync_api import sync_playwright

FIXTURES = Path(__file__).resolve().parents[1] / "tests/v53"


def check(browser, url):
    page = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True,
                            device_scale_factor=2, locale="en-US")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("dialog", lambda dialog: dialog.accept())
    page.set_default_timeout(15000)
    page.goto(url)
    page.tap("#welcome-agree")
    page.wait_for_selector("#phone-status .dot-ok")
    client = page.context.new_cdp_session(page)

    def tab(name):
        page.tap(f'#phone-nav [data-page="{name}"]')

    def confirm(x, y):
        page.touchscreen.tap(x, y)
        page.tap("#pointer-apply")

    def tip():
        return page.locator("#pointer-arrow circle").first.evaluate(
            'el => [+el.getAttribute("cx"), +el.getAttribute("cy")]')

    def drag(x, y, dx, dy):
        for i in range(6):
            client.send("Input.dispatchTouchEvent", {
                "type": "touchMove" if i else "touchStart",
                "touchPoints": [{"x": x + dx * i / 5, "y": y + dy * i / 5}],
            })
        client.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})

    def fine_tune(dx, dy):
        grip = page.locator("#pointer-grip").bounding_box()
        assert min(grip["width"], grip["height"]) >= 60
        x, y = tip()
        drag(grip["x"] + grip["width"] / 2, grip["y"] + grip["height"] / 2, dx, dy)
        a, b = tip()
        assert abs(a - x - dx / 3) < 1 and abs(b - y - dy / 3) < 1, (a, b, x, y)

    def pinch_across_grip():
        grip = page.locator("#pointer-grip").bounding_box()
        x, y = grip["x"] + grip["width"] / 2, grip["y"] + grip["height"] / 2
        # A second contact on the grip should cancel the pending action
        # and start a pinch, even when the first contact is on the photo.
        for event, points in [
            ("touchStart", [(100, 260)]),
            ("touchStart", [(100, 260), (x, y)]),
            ("touchMove", [(70, 260), (x + 15, y)]),
            ("touchEnd", []),
        ]:
            client.send("Input.dispatchTouchEvent", {
                "type": event, "touchPoints": [{"x": a, "y": b, "id": i} for i, (a, b) in enumerate(points)],
            })
        assert page.is_hidden("#pointer-grip")

    def session():
        tab("results")
        with page.expect_download() as save:
            page.tap("#btn-export-session")
        with zipfile.ZipFile(io.BytesIO(save.value.path().read_bytes())) as archive:
            data = json.loads(archive.read("session.json"))
        tab("image")
        return data

    # Load a camera result, then cancel a second capture. The uncalibrated
    # image and all local work must survive cancellation.
    with zipfile.ZipFile(FIXTURES / "uniform.bark") as fixture:
        photo = {"name": "camera.png", "mimeType": "image/png", "buffer": fixture.read("image.png")}
    with page.expect_file_chooser() as picker:
        page.tap("#btn-take-photo")
    assert picker.value.element.get_attribute("capture") == "environment"
    assert picker.value.element.get_attribute("accept") == "image/*"
    picker.value.set_files(photo)
    page.wait_for_selector("#main-canvas")
    assert not page.input_value("#camera-input")
    assert page.is_enabled("#btn-rect-draw-line") and page.is_disabled("#btn-run-analysis")
    assert not session()["current_pxcm"]
    tab("workflow")
    with page.expect_file_chooser() as cancel:
        page.tap("#btn-take-photo")
    cancel.value.set_files([])
    assert page.is_enabled("#btn-rect-draw-line")
    page.tap('[data-section="rectification"] .section-header')

    def on_photo(x, y):
        bounds = page.locator("#main-canvas").bounding_box()
        w, h = bounds["width"], bounds["height"]
        scale = min(w / 300, h / 200) * .9
        return bounds["x"] + w / 2 + (x - 150) * scale, bounds["y"] + h / 2 + (y - 100) * scale

    for level in [25, 175]:
        tab("workflow")
        page.tap("#btn-rect-draw-line")
        page.tap("#main-canvas")
        pinch_across_grip()
        assert page.is_disabled("#touch-finish")
        page.tap("#touch-fit")
        page.touchscreen.tap(*on_photo(20, level))
        fine_tune(18, 9)
        page.tap("#pointer-cancel")
        confirm(*on_photo(20, level))
        assert page.is_disabled("#touch-finish")
        confirm(*on_photo(280, level))
        page.tap("#touch-finish")
        page.wait_for_selector("#touch-mark-add")
        if page.inner_text("#mark-count") == "1":
            page.tap("#touch-mark-delete")
            page.touchscreen.tap(*on_photo(20, level))
            assert page.inner_text("#mark-count") == "1"
            page.tap("#pointer-apply")
        assert page.inner_text("#mark-count") == "0"
        page.tap("#touch-mark-add")
        for x in (35, 265):
            confirm(*on_photo(x, level))
        assert page.inner_text("#mark-count") == "2"
        page.tap("#touch-done")
        page.tap("#touch-calibrate")
        for x in (35, 265):
            confirm(*on_photo(x, level))
        page.fill("#modal-calib-input", "10")
        page.tap("#modal-calib-ok")

    tab("workflow")
    page.tap("#btn-rect-execute")
    page.wait_for_function("""document.querySelector('#btn-rect-draw-line').disabled &&
        !document.querySelector('#btn-crop-interactive').disabled""")
    assert abs(session()["current_pxcm"] - 23) < 0.2
    print("Capture, cancellation, fine adjustment, graduation editing, calibration and rectification passed")

    page.set_input_files("#file-input-session", FIXTURES / "geometry.bark")
    page.wait_for_selector("#tool-inspect:enabled")
    page.tap("#tool-inspect")
    page.tap("#main-canvas")
    fine_tune(27, 0)
    # A rapid confirmation after dragging must not be eaten by a native fling.
    page.tap("#pointer-apply")
    page.wait_for_function("document.querySelector('#last-event').textContent.includes('Fissure #1')")
    page.tap("#touch-done")
    tab("workflow")
    page.tap("#btn-add-depth")
    page.tap("#main-canvas")
    fine_tune(27, 0)
    page.tap("#pointer-apply")
    page.fill("#modal-depth-input", "5.8")
    page.tap("#modal-depth-ok")
    page.tap("#touch-done")
    assert len(session()["fissure_depth_records"]) == 3
    page.tap("#main-canvas")
    page.wait_for_selector("#pointer-help.reading")
    assert "mm" in page.inner_text("#pointer-help")
    page.tap("#touch-delete")
    assert page.is_hidden("#pointer-grip")
    assert len(session()["fissure_depth_records"]) == 2

    page.tap("#touch-zoom")
    drag(140, 261, 110, 100)
    assert page.is_visible("#pointer-box")
    page.tap("#pointer-cancel")
    assert page.is_hidden("#pointer-origin")
    confirm(140, 261)
    assert page.is_visible("#pointer-origin")
    page.touchscreen.tap(254, 367)
    fine_tune(-18, -18)
    assert page.is_visible("#pointer-box")
    page.tap("#pointer-apply")
    page.tap("#touch-fit")
    tab("workflow")
    page.tap('[data-section="cropping"] .section-header')
    page.tap("#btn-crop-interactive")
    page.touchscreen.tap(78, 202)
    assert page.is_visible("#pointer-grip")
    page.tap("#pointer-cancel")
    assert page.is_disabled("#btn-crop-undo")
    confirm(78, 202)
    confirm(292, 423)
    page.wait_for_function("!document.querySelector('#btn-crop-undo').disabled")
    tab("workflow")
    page.tap("#btn-crop-undo")
    page.wait_for_selector("#tool-inspect:enabled")
    page.tap("#main-canvas")
    page.set_viewport_size({"width": 844, "height": 390})
    page.wait_for_selector("#pointer-grip", state="hidden")
    assert page.is_visible("#canvas-actions #next-step")
    assert page.is_visible("#canvas-actions #toggle-fissures")
    page.set_viewport_size({"width": 480, "height": 320})
    page.wait_for_function("document.querySelector('#main-canvas').clientHeight >= 150")
    page.tap("#main-canvas")
    assert page.locator("#pointer-grip").bounding_box()["height"] >= 60
    page.tap("#pointer-cancel")
    assert not errors, errors
    page.close()
    print("Inspector, depth entry and removal, box zoom, crop, undo and rotation passed")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        check(browser, sys.argv[1])
        browser.close()
