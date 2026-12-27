"""Run both guided demos against a local build with Python Playwright and Chromium.

Usage: python tools/check_demo.py http://localhost:5173/
"""

from pathlib import Path
import shutil
import sys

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
    page.on("response", lambda r: samples.append(r.url) if r.ok and "35_2_CS_" in r.url else None)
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
        if not mobile:
            activate("#demo-next")
            return
        cue = frame.locator(".swipe-example")
        cue.wait_for()
        assert frame.locator("#phone-nav").is_visible()
        # Real touch events traverse the iframe and the normal navigation handler.
        bounds = cue.bounding_box()
        for x in [0.8, 0.6, 0.4, 0.2]:
            client.send("Input.dispatchTouchEvent", {
                "type": "touchStart" if x == 0.8 else "touchMove",
                "touchPoints": [{"x": bounds["x"] + x * bounds["width"],
                                 "y": bounds["y"] + bounds["height"] / 2}],
            })
        client.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        cue.wait_for(state="detached")
        assert frame.locator("html").get_attribute("data-page") == "workflow"
        assert not frame.locator("#phone-nav").is_visible()

    def confirm_point(frame):
        if mobile:
            assert frame.locator("#pointer-grip").is_visible()
            activate("#pointer-apply", frame)

    def restored():
        page.locator("#demo-dialog").wait_for(state="detached")
        assert page.locator("#stats-content").text_content() == original
        assert page.locator("#tool-inspect").is_enabled()

    def exports(frame, analyzed):
        frame.locator("#export-controls.demo-target").wait_for()
        assert frame.locator("#btn-export-csv-panel").is_enabled() == analyzed
        for button in ("#btn-export-session", "#btn-export-canvas"):
            assert frame.locator(button).is_enabled()
        assert page.get_attribute(".demo-coach a", "href").endswith("/main/test_images")

    frame = start("rectification")
    introduction(frame)
    for _ in range(2):
        assert frame.locator("#btn-rect-draw-line.demo-target").is_visible()
        assert frame.locator("#btn-clear-image").evaluate("el => !!el.closest('[inert]')")
        activate("#btn-rect-draw-line", frame)
        for cm in [0, 5, 10]:
            activate(f'#demo-pin[value="{cm}"]', frame)
            if mobile and cm == 0:
                # Discarding an aim should leave the same guided mark available.
                activate("#pointer-cancel", frame)
                activate(f'#demo-pin[value="{cm}"]', frame)
            confirm_point(frame)
        activate("#demo-next")  # Finish trace
        activate("#btn-rect-edit-points", frame)
        activate("#demo-checked", frame)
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
            assert frame.locator("#mark-count").inner_text() == "11"
            page.touchscreen.tap(x, y + 12)
            assert frame.locator("#mark-count").inner_text() == "11"
            confirm_point(frame)
            assert frame.locator("#mark-count").inner_text() == "10"
            activate("#touch-mark-add", frame)
        else:
            frame.locator("#main-canvas").click(button="right")
        assert frame.locator("#demo-edited").is_disabled()
        activate("#main-canvas", frame)
        confirm_point(frame)
        assert frame.locator("#demo-edited").is_enabled()
        activate("#demo-edited", frame)
        activate("#btn-rect-calibrate", frame)
        for cm in [4, 5]:
            activate(f'#demo-pin[value="{cm}"]', frame)
            confirm_point(frame)
        assert frame.locator("#modal-calib-input").input_value() == "1"
        activate("#modal-calib-ok", frame)
    activate("#btn-rect-execute", frame)
    activate("#demo-next")
    assert frame.locator("#input-crop-top").input_value() == "29"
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
        assert not frame.locator("#check-analyze-sides").is_checked()
        activate("#demo-next")
        activate("#btn-run-analysis", frame)
        if interrupt:
            activate("#demo-exit")
        else:
            activate("#demo-next")
            activate("#toggle-vx", frame)
            activate("#tool-inspect", frame)
            activate("#main-canvas", frame)
            confirm_point(frame)
            page.locator("#demo-next").wait_for()
            assert "cm²" in page.locator(".demo-coach").inner_text()
            activate("#demo-next")
            assert "_overlay.png" in frame.locator("#stats-content").text_content()
            activate("#demo-next")
            exports(frame, True)
            activate("#demo-next")
        restored()
    from urllib.parse import unquote
    files = [unquote(url) for url in samples]
    assert any("35_2_CS_É (2)" in path and path.endswith(".jpg") for path in files), files
    assert any("35_2_CS_É (2)_overlay" in path and path.endswith(".png") for path in files), files
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
        for phone in (False, True):
            exercise(browser, sys.argv[1], phone)
            print("Phone" if phone else "Desktop", "demo checks passed")
        browser.close()
