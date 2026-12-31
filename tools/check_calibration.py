"""Regression checks for continuing calibration, wheel panning and .bark in Chromium."""
import io
import json
from pathlib import Path
import shutil
import sys
import zipfile

from playwright.sync_api import expect, sync_playwright


DEMO = Path(__file__).resolve().parents[1] / "demo"


def scale_session(calibrated):
    # A horizontal trace through the centre of the 1225 x 1211 photo.
    points = [[200, 605], [1025, 605]]
    line = dict(points=points, polyline=points, cmCoords=[0, 10] if calibrated else [])
    rect = dict(lines=[line] if calibrated else [], currentLine=None if calibrated else line)
    data = dict(version="1.0", analysis_status="not_run", rectification=rect)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as archive:
        archive.writestr("session.json", json.dumps(data))
        archive.write(DEMO / "for_analysis.png", "image.png")
    return buf.getvalue()


def exercise(browser, url):
    page = browser.new_page(viewport={"width": 1366, "height": 900}, locale="en-US")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url)
    page.click("#welcome-agree")
    page.wait_for_selector("#opencv-status-dot.dot-ok", state="attached", timeout=60000)
    canvas = page.locator("#main-canvas")
    trace = page.locator("#btn-rect-draw-line")
    clear = page.locator("#btn-rect-clear-scale")

    def expand(section):
        header = page.locator(f'[data-section="{section}"] .section-header')
        if header.get_attribute("aria-expanded") == "false":
            header.click()

    def load(archive):
        if page.is_enabled("#btn-set-scale"):
            expand("image-loading")
            page.click("#btn-clear-image")
        page.set_input_files("#file-input-session", {
            "name": "photo.bark", "mimeType": "application/zip", "buffer": archive,
        })
        page.wait_for_selector("#btn-set-scale:enabled", state="attached")

    def save():
        expand("export")
        with page.expect_download() as download:
            page.click("#btn-export-session")
        buf = download.value.path().read_bytes()
        with zipfile.ZipFile(io.BytesIO(buf)) as archive:
            return buf, json.loads(archive.read("session.json"))["rectification"]

    load(scale_session(False))
    page.click("#btn-rect-edit-points")
    canvas.hover()
    track = page.locator("#pan-y")
    pos = track.get_attribute("aria-valuenow")
    page.mouse.wheel(0, 115)
    expect(track).not_to_have_attribute("aria-valuenow", pos)
    # No mousemove between the pan and the click. The scale is now far away.
    page.mouse.down()
    page.mouse.up()
    assert len(save()[1]["currentLine"]["points"]) == 2

    load(scale_session(False))
    page.click("#btn-rect-edit-points")
    canvas.dblclick()
    assert len(save()[1]["currentLine"]["points"]) == 3

    load(scale_session(True))
    trace.click()
    expect(page.locator("#btn-rect-execute")).to_be_disabled()
    clear.click()
    expect(page.locator("#btn-rect-execute")).to_be_enabled()
    assert len(save()[1]["lines"]) == 1

    trace.click()
    canvas.click(position={"x": 180, "y": 420})
    expect(trace).to_be_disabled()
    canvas.click(position={"x": 450, "y": 430})
    # Box zoom pauses the second trace. It must not turn it into a one-scale run.
    page.keyboard.press("z")
    expect(page.locator("#btn-rect-execute")).to_be_disabled()
    page.keyboard.press("Escape")
    expect(trace).to_have_text("Resume trace")
    expect(page.locator("#btn-rect-execute")).to_be_disabled()
    trace.click()
    expect(trace).to_have_text("Finish trace")
    draft, rect = save()
    assert len(rect["tempPolyline"]) == 2
    load(draft)
    expect(trace).to_have_text("Finish trace")
    expect(clear).to_be_enabled()
    trace.click()
    expect(page.locator("#btn-rect-edit-points")).to_be_enabled()
    finished = save()[1]
    assert finished["currentLine"]["polyline"] == rect["tempPolyline"]
    assert finished["lines"] == rect["lines"]

    # Check the less precise one-scale option on either side of the same line.
    warning = page.locator("#single-scale-warning")
    for side in ("above", "below"):
        load(scale_session(True))
        page.click("#btn-rect-execute")
        page.click("#single-" + side)
        expect(warning).to_be_visible(timeout=30000)
        file, rect = save()
        assert rect["locked"] and rect["singleScale"] == side
        with zipfile.ZipFile(io.BytesIO(file)) as archive:
            assert json.loads(archive.read("session.json"))["current_pxcm"] == 82.5
            size = archive.read("image.png")[16:24]
            assert (int.from_bytes(size[:4], "big"), int.from_bytes(size[4:], "big")) == (825, 605)
        load(file)
        expect(warning).to_be_visible()
        expect(trace).to_be_disabled()

    page.click("#btn-clear-image")
    page.set_input_files("#file-input", DEMO / "for_pattern_analysis.jpg")
    expand("rectification")
    expect(page.locator("#btn-run-pattern")).to_be_disabled()
    page.click("#btn-set-scale")
    page.fill("#modal-width-input", "10")
    page.click("#modal-ok")
    expand("pattern")
    page.click("#btn-run-pattern")
    page.wait_for_selector("#pattern-stats:not([hidden])", state="attached")
    archive, _ = save()
    page.click("#pattern-header")
    load(archive)
    expect(page.locator("#pattern-header")).to_have_attribute("aria-expanded", "true")
    expect(page.locator("#btn-review-pattern")).to_be_enabled()
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path=shutil.which("chromium")) as browser:
            exercise(browser, sys.argv[1])
    print("Scale editing, partial traces and calibrated pattern sessions passed")
