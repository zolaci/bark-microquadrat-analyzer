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

    def contact(action, *points):
        client.send("Input.dispatchTouchEvent", {
            "type": action, "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in enumerate(points)],
        })

    def drag(x, y, dx, dy):
        for i in range(6):
            contact("touchMove" if i else "touchStart", (x + dx * i / 5, y + dy * i / 5))
        contact("touchEnd")

    def arrow(on):
        if page.get_attribute("#tool-pointer", "aria-pressed") != str(on).lower():
            page.tap("#tool-pointer")
        assert page.get_attribute("#tool-pointer", "aria-pressed") == str(on).lower()

    def hold(x, y, exact=True):
        box = page.locator("#main-canvas").bounding_box()
        lift = min(148, max(80, int(box["height"] * 0.46 + 0.5)))
        # The finger may need to travel past the bottom edge of the canvas.
        start_y = min(y + lift - 12, box["y"] + box["height"] - 8)
        contact("touchStart", (x - 14, start_y))
        assert page.is_visible("#pointer-tip")
        contact("touchMove", (x, y + lift))
        if exact:
            a, b = page.locator("#pointer-tip").evaluate("""el => {
                const m = el.transform.baseVal.getItem(0).matrix;
                return [m.e, m.f];
            }""")
            assert abs(a + box["x"] - x) < 1 and abs(b + box["y"] - y) < 1, (a, b, x, y)

    def place(x, y, exact=True):
        hold(x, y, exact)
        contact("touchEnd")
        assert page.is_hidden("#pointer-tip")

    def pinch():
        contact("touchStart", (100, 260))
        assert page.is_visible("#pointer-tip")
        contact("touchStart", (100, 260), (225, 260))
        contact("touchMove", (70, 260), (250, 260))
        contact("touchEnd")
        assert page.is_hidden("#touch-pointer")

    def track(slider):
        slider.evaluate("el => el.scrollIntoView({block:'center', behavior:'instant'})")
        # A previous vertical fling may still be moving the panel. Wait for
        # stable geometry before sending absolute touch coordinates.
        slider.scroll_into_view_if_needed()
        bounds = slider.bounding_box()
        assert bounds["height"] >= 48
        return bounds["x"] + bounds["width"]/2, bounds["y"] + bounds["height"]/2

    order = page.locator("#phone-nav button").evaluate_all("tabs => tabs.map(t => t.dataset.page)")
    assert order == ["workflow", "image", "results"]
    assert page.get_attribute("html", "data-page") == "workflow"
    contact("touchStart", (194, 792))
    contact("touchMove", (110, 792))
    assert -100 < page.locator('#left-panel').bounding_box()['x'] < -50
    assert 0 < page.locator('#center-panel').bounding_box()['x'] < 390
    contact("touchCancel")
    for dx, destination in [(-132, "image"), (-132, "results"), (132, "image"), (132, "workflow")]:
        drag(194, 792, dx, 0)
        assert page.get_attribute("html", "data-page") == destination

    # Navigation and vertical scrolling must not even send a transient input
    # event. Some settings are expensive to recalculate on every change.
    page.evaluate("""() => {
        window.rangeChanges = [];
        document.addEventListener('input', e => {
            if (e.target.type === 'range') window.rangeChanges.push(e.target.id);
        });
    }""")
    for section, names in [("analysis", ["kernel", "min-area", "min-line"]),
                           ("rectification", ["graduation-sensitivity"])]:
        header = page.locator(f'[data-section="{section}"] .section-header')
        if header.get_attribute("aria-expanded") == "false":
            header.tap()
        for name in names:
            slider = page.locator("#slider-" + name)
            before = slider.input_value()
            if section == "analysis":
                x, y = track(slider)
                drag(x, y, 80, 0)
                raised = float(slider.input_value())
                drag(x+80, y, -100, 0)
                assert float(slider.input_value()) < raised
                assert page.get_attribute("html", "data-page") == "workflow"
                page.evaluate("rangeChanges.length = 0")
                before = slider.input_value()
                drag(x, y, 1, -60)
                assert slider.input_value() == before and not page.evaluate("rangeChanges")
                continue
            for dx, dy, destination in [(-132, 0, "image"), (-42, 0, "workflow"), (2, -60, "workflow")]:
                drag(*track(slider), dx, dy)
                assert page.get_attribute("html", "data-page") == destination
                assert slider.input_value() == before and not page.evaluate("rangeChanges"), name
                if destination != "workflow":
                    tab("workflow")
            x, y = track(slider)
            # Reversing a swipe must not turn it into an edit.
            contact("touchStart", (x, y))
            contact("touchMove", (x - 80, y))
            contact("touchMove", (x, y))
            contact("touchEnd")
            contact("touchStart", (x, y))
            contact("touchCancel")
            assert slider.input_value() == before and not page.evaluate("rangeChanges"), name
            assert page.get_attribute("html", "data-page") == "workflow"
            slider.locator("..").tap()
            tapped = slider.input_value()
            assert tapped != before and page.evaluate("rangeChanges") == ["slider-" + name], name
            # A drag that starts to the right adjusts live. It can reverse
            # past the starting point without turning into a page swipe.
            contact("touchStart", (x, y))
            contact("touchMove", (x + 70, y))
            assert float(slider.input_value()) > float(tapped)
            contact("touchMove", (x - 70, y))
            contact("touchEnd")
            assert float(slider.input_value()) < float(tapped)
            assert page.get_attribute("html", "data-page") == "workflow"
            drag(x - 70, y, 70, 0)
            raised = slider.input_value()
            contact("touchStart", (x, y))
            page.wait_for_timeout(400)
            contact("touchMove", (x - 80, y))
            contact("touchEnd")
            assert float(slider.input_value()) < float(raised)
            assert page.get_attribute("html", "data-page") == "workflow"
            page.evaluate("rangeChanges.length = 0")
    print("All four sliders distinguish left swipes and scrolling from taps, drags and holds")
    page.reload()
    page.tap("#welcome-agree")
    page.wait_for_selector("#phone-status .dot-ok")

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
    page.context.grant_permissions([], origin=url)
    page.tap("#btn-take-photo")
    page.wait_for_selector("#camera-retry")
    with page.expect_file_chooser() as picker:
        page.tap("#camera-native")
    assert picker.value.element.get_attribute("capture") == "environment"
    assert picker.value.element.get_attribute("accept") == "image/*"
    picker.value.set_files(photo)
    page.wait_for_selector("#main-canvas")
    assert page.is_hidden("#camera-dialog")
    assert page.is_enabled("#btn-rect-draw-line") and page.is_disabled("#btn-run-analysis")
    assert "right" in page.inner_text("#swipe-hint")
    for dx, destination in [(132, "workflow"), (-132, "image"), (-132, "results")]:
        drag(194, 300 if destination != "image" else 792, dx, 0)
        assert page.get_attribute("html", "data-page") == destination
    assert not session()["current_pxcm"]
    tab("workflow")
    page.tap("#btn-take-photo")
    with page.expect_file_chooser() as cancel:
        page.tap("#camera-native")
    cancel.value.set_files([])
    page.tap("#camera-dialog .cancel")
    assert page.is_enabled("#btn-rect-draw-line")
    page.tap('[data-section="rectification"] .section-header')
    assert page.get_attribute("#tool-pointer", "aria-pressed") == "false"

    def on_photo(x, y):
        bounds = page.locator("#main-canvas").bounding_box()
        w, h = bounds["width"], bounds["height"]
        scale = min(w / 300, h / 200) * .9
        return bounds["x"] + w / 2 + (x - 150) * scale, bounds["y"] + h / 2 + (y - 100) * scale

    for level in [25, 175]:
        tab("workflow")
        page.tap("#btn-rect-draw-line")
        arrow(True)
        pinch()
        assert page.is_disabled("#touch-finish")
        page.tap("#touch-fit")
        hold(*on_photo(20, level))
        contact("touchCancel")
        assert page.is_hidden("#touch-pointer")
        place(*on_photo(20, level))
        assert page.is_disabled("#touch-finish")
        place(*on_photo(280, level))
        page.tap("#touch-finish")
        page.wait_for_selector("#touch-mark-add")
        if page.inner_text("#mark-count") == "1":
            page.tap("#touch-mark-delete")
            hold(*on_photo(20, level), exact=False)
            assert page.inner_text("#mark-count") == "1"
            contact("touchEnd")
        assert page.inner_text("#mark-count") == "0"
        page.tap("#touch-mark-add")
        for x in (35, 265):
            place(*on_photo(x, level), exact=False)
        assert page.inner_text("#mark-count") == "2"
        page.tap("#touch-done")
        page.tap("#touch-calibrate")
        # Confirm that the real canvas highlights each selection, including index zero.
        for x in (35, 265):
            hold(*on_photo(x, level), exact=False)
            page.wait_for_function("""() => {
                const c = document.querySelector('#main-canvas');
                const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
                for (let i=0; i<pixels.length; i+=4) {
                    if (pixels[i]===70 && pixels[i+1]===255 && pixels[i+2]===250) return true;
                }
                return false;
            }""")
            contact("touchEnd")
        assert page.input_value("#modal-calib-input") == "1"
        page.fill("#modal-calib-input", "10")
        page.tap("#modal-calib-ok")
        if level == 25:
            tab("workflow")
            page.tap("#btn-rect-execute")
            page.wait_for_selector("#single-below:enabled")
            page.tap(".single-scale .cancel")

    tab("workflow")
    page.tap("#btn-rect-execute")
    page.wait_for_function("""document.querySelector('#btn-rect-draw-line').disabled &&
        !document.querySelector('#btn-crop-interactive').disabled""")
    assert abs(session()["current_pxcm"] - 23) < 0.2
    print("Capture, cancellation, aiming, graduation editing, calibration and rectification passed")

    page.set_input_files("#file-input-session", FIXTURES / "geometry.bark")
    page.wait_for_selector("#tool-inspect:enabled")
    arrow(True)
    page.tap("#tool-inspect")
    hold(204, 312)
    assert "Fissure #1" not in page.inner_text("#last-event")
    contact("touchEnd")
    page.wait_for_function("document.querySelector('#last-event').textContent.includes('Fissure #1')")
    page.tap("#touch-done")
    tab("workflow")
    page.tap("#btn-add-depth")
    hold(204, 312)
    assert page.is_hidden("#modal-depth-input")
    contact("touchEnd")
    page.fill("#modal-depth-input", "5.8")
    page.tap("#modal-depth-ok")
    page.tap("#touch-done")
    assert len(session()["fissure_depth_records"]) == 3
    place(204, 312)
    page.wait_for_selector("#pointer-help.reading")
    assert "mm" in page.inner_text("#pointer-help")
    page.tap("#touch-delete")
    assert page.is_hidden("#touch-pointer")
    assert len(session()["fissure_depth_records"]) == 2

    page.tap("#touch-zoom")
    place(140, 261)
    assert page.is_visible("#pointer-origin")
    place(142, 263)
    assert page.is_visible("#pointer-origin") and page.is_hidden("#pointer-box")
    hold(254, 367)
    assert page.is_visible("#pointer-box")
    contact("touchEnd")
    assert page.is_hidden("#pointer-origin")
    page.tap("#touch-fit")
    arrow(False)
    page.tap("#touch-zoom")
    drag(140, 261, 110, 100)
    assert page.is_hidden("#touch-pointer") and page.is_hidden("#touch-done")
    page.tap("#touch-fit")
    tab("workflow")
    page.tap('[data-section="cropping"] .section-header')
    page.tap("#btn-crop-interactive")
    arrow(True)
    hold(78, 202)
    contact("touchCancel")
    assert page.is_disabled("#btn-crop-undo")
    place(78, 202)
    place(292, 423)
    page.wait_for_function("!document.querySelector('#btn-crop-undo').disabled")
    tab("workflow")
    page.tap("#btn-crop-undo")
    page.wait_for_selector("#tool-inspect:enabled")
    arrow(False)
    page.tap("#tool-inspect")
    page.tap("#main-canvas")
    page.wait_for_function("document.querySelector('#last-event').textContent.includes('#')")
    assert page.is_hidden("#touch-pointer")
    page.tap("#touch-done")
    arrow(True)
    hold(204, 312)
    page.set_viewport_size({"width": 844, "height": 390})
    page.wait_for_selector("#touch-pointer", state="hidden")
    contact("touchEnd")
    assert page.is_visible("#canvas-actions #next-step")
    assert page.is_visible("#canvas-actions #toggle-fissures")
    # Even with just a footer below the photo the tip must reach its bottom.
    box = page.locator("#main-canvas").bounding_box()
    x = box["x"] + box["width"] / 2
    contact("touchStart", (x, box["y"] + box["height"] - 10))
    contact("touchMove", (x, 374))
    tip_y = page.locator("#pointer-tip").evaluate("el => el.transform.baseVal.getItem(0).matrix.f")
    assert box["height"] - 6 <= tip_y < box["height"], (box, tip_y)
    contact("touchCancel")
    page.set_viewport_size({"width": 480, "height": 320})
    page.wait_for_function("document.querySelector('#main-canvas').clientHeight >= 150")
    place(140, 150)
    arrow(False)
    assert not errors, errors
    page.close()
    print("Inspector, depth entry and removal, box zoom, crop, undo and rotation passed")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        check(browser, sys.argv[1])
        browser.close()
