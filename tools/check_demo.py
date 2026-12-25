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
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(20000)
    page.goto(url)
    assert page.inner_text("#welcome-agree") == ("Elfogadom" if mobile else "Agree")
    page.click("#welcome-agree")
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
    original = page.locator("#stats-content").text_content()

    def start(kind):
        activate("#tool-demo")
        activate(f'[data-demo="{kind}"]')
        page.locator("#demo-workspace.ready").wait_for()
        return page.frame_locator("#demo-workspace")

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
    activate("#demo-next")
    for ruler in ("top", "bottom"):
        assert frame.locator("#btn-rect-draw-line.demo-target").is_visible()
        assert frame.locator("#btn-clear-image").evaluate("el => !!el.closest('[inert]')")
        activate("#btn-rect-draw-line", frame)
        for cm in [0, 5, 10]:
            activate(f'#demo-pin[value="{cm}"]', frame)
        activate("#demo-next")  # Finish ruler
        activate("#btn-rect-edit-points", frame)
        activate("#demo-checked", frame)
        # The tour centres the view at 5 cm. Remove and replace this mark.
        if mobile:
            activate("#demo-remove", frame)
            activate("#main-canvas", frame)
            activate("#demo-remove", frame)
        else:
            frame.locator("#main-canvas").click(button="right")
        assert frame.locator("#demo-edited").is_disabled()
        activate("#main-canvas", frame)
        assert frame.locator("#demo-edited").is_enabled()
        activate("#demo-edited", frame)
        activate("#btn-rect-calibrate", frame)
        for cm in [4, 5]:
            activate(f'#demo-pin[value="{cm}"]', frame)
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
        activate("#demo-next")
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
            page.locator("#demo-next").wait_for()
            assert "cm²" in page.locator(".demo-coach").inner_text()
            activate("#demo-next")
            assert "_overlay.png" in frame.locator("#stats-content").text_content()
            activate("#demo-next")
            exports(frame, True)
            activate("#demo-next")
        restored()
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
        for phone in (False, True):
            exercise(browser, sys.argv[1], phone)
            print("Phone" if phone else "Desktop", "demo checks passed")
        browser.close()
