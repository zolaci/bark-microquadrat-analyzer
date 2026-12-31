"""Check 4/b on desktop and touch layouts with Python Playwright.

Usage: python tools/check_patterns.py http://localhost:5173/ [--phone chromium|webkit]
"""

import argparse
import base64
import csv
import io
import json
from pathlib import Path
import shutil
import zipfile

from playwright.sync_api import expect, sync_playwright


def fixture(page):
    # A light diamond, dark ellipse, compact spot and a long crack. Generate
    # native pixels to avoid differences in path antialiasing between browsers.
    png = page.evaluate("""() => {
        const canvas = document.createElement('canvas');
        canvas.width = 320;
        canvas.height = 220;
        const ctx = canvas.getContext('2d');
        const image = ctx.createImageData(320, 220);
        for (let y = 0; y < 220; y++) for (let x = 0; x < 320; x++) {
            let d = 0;
            if (((x-60)/20)**2 + ((y-60)/7)**2 <= 1) d = -65;
            if (Math.abs(x-170)/22 + Math.abs(y-80)/10 <= 1) d = 75;
            if ((x-235)**2 + (y-120)**2 <= 121) d = 60;
            if (x > 280 && x < 287 && y > 10 && y < 200) d = -100;
            image.data.set([134+d, 124+d, 111+d, 255], 4 * (y*320 + x));
        }
        ctx.putImageData(image, 0, 0);
        return canvas.toDataURL('image/png').split(',')[1];
    }""")
    return {"name": "features.png", "mimeType": "image/png", "buffer": base64.b64decode(png)}


def shape_fixture(page):
    # Share the deterministic 24-object fixture with the detector unit test.
    # The test supplies this module without including it in the website.
    module = Path(__file__).resolve().parents[1] / "tests/fixtures/patterns.js"
    page.route("**/fixtures/patterns.js", lambda route: route.fulfill(path=module, content_type="text/javascript"), times=1)
    png = page.evaluate("""async () => {
        const {practiceImage} = await import('/fixtures/patterns.js');
        const {width, height, data} = practiceImage();
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0);
        return canvas.toDataURL('image/png').split(',')[1];
    }""")
    return {"name": "shapes.png", "mimeType": "image/png", "buffer": base64.b64decode(png)}


def rotate_phone(page, width, height):
    page.set_viewport_size({"width": width, "height": height})
    page.wait_for_function(
        "([w,h]) => innerWidth === w && innerHeight === h", arg=[width, height])
    # Let the canvas ResizeObserver and responsive layout settle.
    page.evaluate("() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(() => ok(true))))")


def phone_review(page):
    # Check actual scrollable extents. Playwright can otherwise scroll a
    # clipped button sideways to tap it, hiding an unusable layout.
    def check_controls(width, height):
        rotate_phone(page, width, height)
        expect(page.locator("#main-canvas")).to_be_visible()
        expect(page.locator("#canvas-actions #pattern-layers")).to_be_visible()
        for selector in ("#canvas-actions", "#phone-nav", "#phone-dock"):
            visible, content = page.locator(selector).evaluate("el => [el.clientWidth, el.scrollWidth]")
            assert 0 < visible and content <= visible + 1, (selector, width, height, visible, content)

    expect(page.locator("html")).to_have_attribute("data-page", "image")
    for w, h in [(320, 568), (568, 320)]:
        check_controls(w, h)
    page.tap("#phone-nav [data-page=workflow]")
    page.tap("#btn-review-pattern")
    expect(page.locator("#pattern-review .status-pending")).to_be_visible()
    check_controls(568, 320)
    page.tap("#pattern-accept")
    check_controls(320, 568)
    page.tap("#pattern-undo")
    page.tap("#pattern-done")
    expect(page.locator("#pattern-review")).to_be_hidden()
    rotate_phone(page, 390, 844)


def phone_tour(page):
    previous = page.locator("#pattern-stats").text_content()
    rotate_phone(page, 320, 568)
    page.tap("#tool-demo")
    for width, height in [(320, 568), (568, 320)]:
        rotate_phone(page, width, height)
        for option in ("rectification", "analysis", "pattern", "combined"):
            expect(page.locator(f'[data-demo="{option}"]')).to_be_in_viewport(ratio=0.99)
    rotate_phone(page, 390, 844)
    page.tap("[data-demo=pattern]")
    page.wait_for_selector("#demo-workspace.ready")
    frame = page.frame_locator("#demo-workspace")
    # Use the skip-swipe path here. check_demo.py tests real Chromium swipes.
    frame.locator(".swipe-example").wait_for()
    page.tap("#demo-next")
    frame.locator("#pattern-header.demo-target").tap()
    frame.locator("#btn-run-pattern.demo-target").tap()
    page.tap("#demo-next")
    frame.locator("#tool-inspect.demo-target").tap()
    frame.locator("#pattern-review.demo-target #pattern-accept").tap()
    frame.locator("#pattern-done").tap()
    expect(frame.locator("#pattern-stats.demo-target")).to_contain_text("100 cm²")
    page.tap("#demo-next")
    expect(frame.locator("#export-controls.demo-target #btn-export-csv-panel")).to_be_enabled()
    page.tap("#demo-next")
    page.wait_for_selector("#demo-dialog", state="detached")
    assert page.locator("#pattern-stats").text_content() == previous


def exercise(browser, url, mobile, *, device=None):
    page = browser.new_page(
        **(device or dict(viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 940},
                          has_touch=mobile, is_mobile=mobile)),
        locale="hu-HU" if mobile else "en-US",
    )
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(20000)

    def activate(selector):
        item = page.locator(selector)
        item.tap() if mobile else item.click()

    def tab(name):
        if mobile and page.locator("html").get_attribute("data-page") != name:
            activate(f"#phone-nav [data-page={name}]")

    def expand(name):
        selector = f"[data-section={name}] .section-header"
        if page.locator(selector).get_attribute("aria-expanded") == "false":
            activate(selector)

    def download(selector):
        with page.expect_download() as save:
            activate(selector)
        return save.value.path().read_bytes()

    def csv_row():
        data = download("#btn-export-csv-panel")
        row, = csv.DictReader(io.StringIO(data.decode("utf-8-sig")))
        assert not any("median" in key.lower() or "iqr" in key.lower() for key in row)
        return row

    def summary():
        return {key[8:]: value for key, value in csv_row().items() if key.startswith("Pattern_")}

    def results():
        tab("results")
        expand("statistics")
        expect(page.locator("#pattern-stats")).to_be_visible()
        expect(page.locator("#pattern-stats dd").first).to_have_text("3")
        expect(page.locator("#pattern-stats .pattern-warning, #stats-panel .pattern-totals")).to_have_count(0)
        assert "pattern." not in page.inner_text("#pattern-stats")
        assert "mm²" in page.inner_text("#pattern-stats")
        expand("export")
        assert page.is_enabled("#btn-export-csv-panel")

    def open_rectified(image, width):
        expand("image-loading")
        with page.expect_file_chooser() as picker:
            activate("#btn-load-rectified-panel")
        picker.value.set_files(image)
        page.fill("#modal-width-input", width)
        activate("#modal-ok")
        page.locator("#btn-run-pattern:enabled").wait_for(state="attached")
        tab("workflow")
        expand("pattern")
        expect(page.locator("#pattern-instruction")).to_be_hidden()

    page.goto(url)
    activate("#welcome-agree")
    open_rectified(fixture(page), "3.2")
    assert page.input_value("#select-fissure-tone") == ""
    assert "4/b" in page.text_content("[data-section=pattern] .section-header")
    activate("#pattern-options summary")
    page.fill("#pattern-marginMm", "1")
    activate("#btn-run-pattern")
    page.locator("#btn-review-pattern:not([hidden]):enabled").wait_for(state="attached")
    assert page.is_hidden("#pattern-review")
    assert page.locator("#pattern-bands, #pattern-manual, #btn-pattern-objects, #btn-pattern-summary").count() == 0
    tab("workflow")
    activate("#btn-review-pattern")
    expect(page.locator("#pattern-review .status-pending")).to_be_visible(timeout=30000)
    expect(page.locator("#tool-inspect")).to_have_attribute("aria-pressed", "true")
    activate("#tool-inspect")
    expect(page.locator("#tool-inspect")).to_have_attribute("aria-pressed", "false")
    activate("#tool-inspect")
    expect(page.locator("#pattern-review")).to_be_visible()
    assert "pattern." not in page.inner_text("#pattern-review")
    assert "mm²" in page.inner_text(".pattern-measures")

    # Review two of three proposals and leave one pending. A rejected
    # feature must stay available for correction but leave the totals.
    if not mobile:
        expand("view-overlays")
        activate("#pattern-added")
        assert not page.is_checked("#pattern-added")
    page.select_option("#pattern-kind", "other")
    page.select_option("#pattern-shape", "irregular")
    activate("#pattern-accept")
    activate("#pattern-reject")
    activate("#pattern-undo")
    activate("#pattern-reject")
    expect(page.locator("#pattern-review .status-pending")).to_be_visible()
    if not mobile:
        assert not page.is_checked("#pattern-added")
        activate("#pattern-added")
    activate("#pattern-add")
    page.select_option("#pattern-new-kind", "lenticel")
    activate("#main-canvas")
    expect(page.locator("#pattern-review .status-accepted")).to_be_visible()
    assert page.locator("#pattern-shape").count() == 0
    activate("#pattern-done")

    # Changing the frame and tilt recalculates the existing features, even
    # without repeating detection or losing the manual observation.
    tab("workflow")
    page.fill("#pattern-axisDeg", "90")
    page.fill("#pattern-marginMm", "2")
    page.locator("#pattern-marginMm").blur()
    results()
    changed = summary()
    assert changed["axisDeg"] == "90" and changed["detectionAxisDeg"] == "0"
    assert changed["axialPct"] == "100" and changed["centerOnlyCount"] == "1"
    assert float(changed["areaCm2"]) == 5.04
    tab("workflow")
    page.fill("#pattern-marginMm", "1")
    page.locator("#pattern-marginMm").blur()

    # Number labels must change the actual rendered layer.
    tab("image")
    expand("view-overlays")
    canvas = page.locator("#main-canvas")
    before = canvas.evaluate("el => el.toDataURL()")
    activate("#pattern-numbers")
    expect(page.locator("#pattern-numbers")).to_be_checked()
    page.wait_for_function("previous => document.querySelector('#main-canvas').toDataURL() !== previous", arg=before)
    results()
    saved_summary = summary()
    assert saved_summary["reviewed_count"] == "2"
    assert saved_summary["count"] == "3" and float(saved_summary["areaCm2"]) == 6
    assert "Total_Fissures" not in csv_row()
    archive = download("#btn-export-session")
    with zipfile.ZipFile(io.BytesIO(archive)) as saved:
        assert "fissure_mask.png" not in saved.namelist()
        data = json.loads(saved.read("session.json"))
    assert data["analysis_status"] == "not_run" and data["current_pxcm"] == 100
    assert data["pattern_layers"]["numbers"]
    assert data["pattern_analysis"]["run"]["found"] == 3
    objects = data["pattern_analysis"]["objects"]
    assert len(objects) == 4
    assert [row["status"] for row in objects] == ["accepted", "rejected", "pending", "accepted"]
    assert objects[0]["kind"] == "other" and objects[0]["shapeOverride"] == "irregular"
    assert objects[3]["source"] == "manual" and objects[3]["kind"] == "lenticel"
    assert len(objects[3]["points"]) == 1

    # Start clean so a stale DOM or worker cannot masquerade as restoration.
    page.reload()
    activate("#welcome-agree")
    with page.expect_file_chooser() as picker:
        activate("#btn-load-session-panel")
    picker.value.set_files({"name": "features.bark", "mimeType": "application/zip", "buffer": archive})
    page.locator("#pattern-stats:not([hidden])").wait_for(state="attached")
    results()
    assert page.is_checked("#pattern-numbers")
    assert summary() == saved_summary

    tab("workflow")
    expand("cropping")
    page.fill("#input-crop-top", "1")
    page.once("dialog", lambda dialog: dialog.accept())
    activate("#btn-crop-margins")
    page.locator("#btn-crop-undo:enabled").wait_for(state="attached")
    assert page.locator("#pattern-stats[hidden]").count() == 1
    assert page.is_disabled("#btn-export-csv-panel")
    tab("workflow")
    activate("#btn-crop-undo")
    page.locator("#pattern-stats:not([hidden])").wait_for(state="attached")
    results()
    assert summary() == saved_summary
    # Exercise a separate hand-traced outline through the canvas. These
    # positions are CSS pixels around the fitted photo's centre.
    def mark(dx, dy):
        box = canvas.bounding_box()
        x = box["x"] + box["width"] / 2 + dx
        y = box["y"] + box["height"] / 2 + dy
        page.touchscreen.tap(x, y) if mobile else page.mouse.click(x, y)

    tab("workflow")
    activate("#btn-clear-image")
    expand("pattern")
    expect(page.locator("#btn-pattern-practice")).to_have_count(0)
    expect(page.locator("#pattern-instruction")).to_be_hidden()
    open_rectified(shape_fixture(page), "10")
    # A search limited to sub-millimetre features produces no proposals.
    # Review must still let the operator add a missed outline.
    activate("#pattern-options summary")
    page.fill("#pattern-minMm", "0.1")
    page.fill("#pattern-maxMm", "0.4")
    activate("#btn-run-pattern")
    page.locator("#btn-review-pattern:not([hidden]):enabled").wait_for(state="attached")
    tab("workflow")
    activate("#btn-review-pattern")
    activate("#pattern-outline")
    for dx, dy in [(-55, -35), (55, -35), (55, 35), (-55, 35)]:
        mark(dx, dy)
    activate("#pattern-finish")
    count = page.locator("#pattern-stats dd").first
    expect(count).to_have_text("1")
    activate(".pattern-refine summary")
    activate("#pattern-split")
    mark(0, -55)
    mark(0, 55)
    expect(count).to_have_text("2")
    activate(".pattern-refine summary")
    activate("#pattern-merge")
    mark(28, 0)
    expect(count).to_have_text("1")
    activate("#pattern-undo")
    expect(count).to_have_text("2")
    activate("#pattern-done")
    tab("workflow")
    page.once("dialog", lambda dialog: dialog.accept())
    activate("#btn-clear-pattern")
    page.fill("#pattern-minMm", "0.8")
    page.fill("#pattern-maxMm", "80")
    activate("#btn-run-pattern")
    page.locator("#btn-review-pattern:not([hidden]):enabled").wait_for(state="attached")
    assert page.is_hidden("#pattern-review")
    assert page.locator("#pattern-bands, #pattern-manual, #btn-pattern-objects, #btn-pattern-summary").count() == 0
    tab("workflow")
    activate("#btn-review-pattern")
    expect(page.locator("#pattern-review .status-pending")).to_be_visible(timeout=30000)
    page.once("dialog", lambda dialog: dialog.accept())
    activate("#pattern-all")
    activate("#pattern-done")
    tab("results")
    expand("export")
    record = summary()
    for prefix in ("", "reviewed_"):
        assert record[prefix+"count"] == "24" and record[prefix+"areaCm2"] == "80"
        assert record[prefix+"bandCount"] == "4" and record[prefix+"diamondCount"] == "8"
        assert record[prefix+"ellipseCount"] == record[prefix+"roundCount"] == "8"

    # Existing calibrated 4/a session. Compare ridge area with the source
    # mask independently of both the detector and its statistics panel.
    tab("workflow")
    activate("#btn-clear-image")
    expand("image-loading")
    source = Path(__file__).resolve().parents[1] / "tests/v53/geometry.bark"
    page.set_input_files("#file-input-session", source)
    page.locator("#tool-inspect:enabled").wait_for(state="attached")
    tab("results")
    expand("export")
    fissure = csv_row()
    assert "Total_Fissures" in fissure and "Pattern_count" not in fissure
    tab("workflow")
    expand("pattern")
    assert page.input_value("#pattern-area") == "whole"
    page.select_option("#pattern-area", "ridge")
    activate("#btn-run-pattern")
    page.locator("#btn-review-pattern:not([hidden]):enabled").wait_for(state="attached")
    tab("image")
    expand("view-overlays")
    assert page.is_visible("#pattern-area-layer") and page.is_checked("#pattern-area-layer")
    assert page.is_hidden("#fissure-layers")
    activate("#view-fissure")
    assert page.is_visible("#fissure-layers") and page.is_hidden("#pattern-layers")
    activate("#view-pattern")
    tab("results")
    expect(page.locator("#pattern-stats + #stats-content")).to_be_visible()
    combined = csv_row()
    assert combined["Pattern_area"] == "ridge"
    assert {k: combined[k] for k in fissure} == fissure
    with zipfile.ZipFile(source) as saved:
        mask = base64.b64encode(saved.read("ridge_mask.png")).decode()
    pixels = page.evaluate("""async mask => {
        const image = new Image();
        image.src = 'data:image/png;base64,' + mask;
        await image.decode();
        const c = document.createElement('canvas');
        c.width = image.width; c.height = image.height;
        const ctx = c.getContext("2d");
        ctx.drawImage(image, 0, 0);
        const data = ctx.getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i=0; i<data.length; i+=4) if (data[i]) n++;
        return n;
    }""", mask)
    assert abs(float(combined["Pattern_areaCm2"]) - pixels / float(combined["Scale_px_per_cm"])**2) < 1e-6
    assert 0 < float(combined["Pattern_areaCm2"]) < float(combined["Image_Area_cm2"])
    joint = download("#btn-export-session")
    tab("workflow")
    activate("#btn-clear-image")
    page.set_input_files("#file-input-session", {"name":"both.bark", "mimeType":"application/zip", "buffer":joint})
    page.locator("#pattern-stats:not([hidden])").wait_for(state="attached")
    expect(page.locator("#pattern-header")).to_have_attribute("aria-expanded", "true")
    expect(page.locator("#view-pattern")).to_have_attribute("aria-pressed", "true")
    tab("results")
    expect(page.locator("#pattern-stats + #stats-content")).to_be_visible()
    assert csv_row() == combined

    # Exercise the GitHub picker without depending on network availability or
    # API quotas. These are regression ranges for suggestions, not true counts.
    photos = [
        ("Prunus_avium_DBH_26_pattern.jpg", "strips", 6, 9),
        ("Fagus_sylvatica_DBH_26_pattern.jpg", "warm", 250, 600),
        ("Tilia_tomentosa_DBH_15_pattern.jpg", "warm", 150, 450),
        ("Populus_alba_DBH_15_pattern.jpg", "groups", 25, 70),
    ]
    for name, method, lo, hi in photos:
        tab("workflow")
        activate("#btn-clear-image")
        expand("image-loading")
        activate("#btn-open-repo")
        expect(page.locator("#repo-patterns")).to_be_visible()
        species, dbh = name.split('_DBH_')
        label = f"{species.replace('_', ' ')}, DBH={dbh.split('_')[0]} cm"
        item = page.get_by_role("button", name=label, exact=True)
        expect(item).to_have_attribute("aria-describedby", "repo-patterns")
        assert page.locator(".repo-list h3").evaluate_all("hs => hs.map(h => h.id).slice(0,3)") == [
            "repo-originals", "repo-rectifiedSamples", "repo-patterns"]
        item.tap() if mobile else item.click()
        page.locator("#btn-run-pattern:enabled").wait_for(state="attached")
        assert page.is_hidden("#pattern-stats")
        assert page.is_disabled("#btn-export-csv-panel")
        tab("workflow")
        expect(page.locator("#pattern-header")).to_have_attribute("aria-expanded", "true")
        activate("#btn-run-pattern")
        page.locator("#pattern-stats:not([hidden])").wait_for(state="attached")
        assert page.is_hidden("#modal-width-input")
        assert page.is_hidden("#pattern-review")
        assert page.locator("#pattern-bands, #pattern-manual, #btn-pattern-objects, #btn-pattern-summary").count() == 0
        if mobile and method == "strips":
            phone_review(page)
        tab("results")
        expand("export")
        row = csv_row()
        proposed = {k[8:]: v for k,v in row.items() if k.startswith("Pattern_")}
        assert row["Image_Name"] == name and proposed["method"] == method, name
        assert abs(float(proposed["imageWidthPx"]) / float(row["Scale_px_per_cm"]) - 10) < 1e-6
        assert proposed["reviewed_count"] == "0" and proposed["pending"] == proposed["count"]
        assert lo <= int(proposed["count"]) <= hi, (name, proposed["count"])
        if method == "strips":
            assert float(proposed["transversePct"]) == 100
            assert float(proposed["meanLengthMm"]) > 35
            assert int(proposed["edgeCount"]) >= 3
        print(name, proposed["method"], proposed["count"], "suggestions", flush=True)

    if mobile:
        phone_tour(page)
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--phone", choices=("chromium", "webkit"), help="Use a Playwright phone profile only")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        if args.phone:
            profile = "iPhone 13" if args.phone == "webkit" else "Pixel 5"
            browser = getattr(playwright, args.phone).launch()
            print(profile, args.phone, browser.version, flush=True)
            try:
                exercise(browser, args.url, True, device=playwright.devices[profile])
            except Exception:
                import traceback
                print("::error::" + traceback.format_exc().replace("%", "%25").replace("\n", "%0A")[:2400])
                raise
            print(profile, "touch checks passed", flush=True)
        else:
            browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
            for phone in (False, True):
                exercise(browser, args.url, phone)
                print("Phone" if phone else "Desktop", "pattern checks passed", flush=True)
        browser.close()
