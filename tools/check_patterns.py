"""Check 4/b on desktop and a touch viewport with Chromium and Python Playwright.

Usage: python tools/check_patterns.py http://localhost:5173/
"""

import base64
import csv
import io
import json
import shutil
import sys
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


def exercise(browser, url, mobile):
    page = browser.new_page(
        viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 940},
        has_touch=mobile, is_mobile=mobile, locale="hu-HU" if mobile else "en-US",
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

    def rows(name):
        data = download("#btn-pattern-" + name)
        return list(csv.DictReader(io.StringIO(data.decode("utf-8-sig"))))

    def results():
        tab("results")
        expand("statistics")
        expect(page.locator("#pattern-stats")).to_be_visible()
        expect(page.locator("#pattern-stats .pattern-totals b").first).to_have_text("3")
        expect(page.locator("#pattern-stats .pattern-warning")).to_have_count(2)
        assert "pattern." not in page.inner_text("#pattern-stats")
        assert "mm²" in page.inner_text("#pattern-stats")
        expand("export")
        assert page.is_disabled("#btn-export-csv-panel")

    page.goto(url)
    activate("#welcome-agree")
    with page.expect_file_chooser() as picker:
        activate("#btn-load-rectified-panel")
    picker.value.set_files(fixture(page))
    page.fill("#modal-width-input", "3.2")
    activate("#modal-ok")
    page.locator("#btn-run-pattern:enabled").wait_for(state="attached")
    tab("workflow")
    expand("pattern")
    assert page.input_value("#select-fissure-tone") == ""
    assert "4/b" in page.text_content("[data-section=pattern] .section-header")
    activate("#pattern-options summary")
    page.fill("#pattern-marginMm", "1")
    activate("#btn-run-pattern")
    page.locator("#btn-review-pattern:not([hidden]):enabled").wait_for(state="attached")
    assert page.is_hidden("#pattern-review")
    assert not page.is_checked("#pattern-bands")
    tab("workflow")
    activate("#btn-review-pattern")
    expect(page.locator("#pattern-review .status-pending")).to_be_visible(timeout=30000)
    assert "pattern." not in page.inner_text("#pattern-review")
    assert "mm²" in page.inner_text(".pattern-measures")

    # Review two of three proposals and leave one pending. A rejected
    # feature must stay available for correction but leave the totals.
    page.select_option("#pattern-kind", "other")
    page.select_option("#pattern-shape", "irregular")
    activate("#pattern-accept")
    activate("#pattern-reject")
    activate("#pattern-undo")
    activate("#pattern-reject")
    expect(page.locator("#pattern-review .status-pending")).to_be_visible()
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
    changed = rows("summary")[1]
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
    summary = {row["scope"]: row for row in rows("summary")}
    assert summary["reviewed"]["count"] == "2"
    assert summary["inclusive"]["count"] == "3"
    assert float(summary["inclusive"]["areaCm2"]) == 6
    objects = rows("objects")
    assert len(objects) == 4
    assert [row["status"] for row in objects] == ["accepted", "rejected", "pending", "accepted"]
    assert {row["measuredShape"] for row in objects[:3]} == {"round", "ellipse", "diamond"}
    assert objects[0]["kind"] == "other" and objects[0]["shapeOverride"] == "irregular"
    assert objects[3]["source"] == "manual" and objects[3]["kind"] == "lenticel"
    assert objects[3]["areaMm2"] == "" and objects[3]["centerXmm"]

    archive = download("#btn-export-session")
    with zipfile.ZipFile(io.BytesIO(archive)) as saved:
        assert "fissure_mask.png" not in saved.namelist()
        data = json.loads(saved.read("session.json"))
    assert data["analysis_status"] == "not_run" and data["current_pxcm"] == 100
    assert data["pattern_layers"]["numbers"]
    assert data["pattern_analysis"]["run"]["found"] == 3
    assert len(data["pattern_analysis"]["objects"]) == 4

    # Start clean so a stale DOM or worker cannot masquerade as restoration.
    page.reload()
    activate("#welcome-agree")
    with page.expect_file_chooser() as picker:
        activate("#btn-load-session-panel")
    picker.value.set_files({"name": "features.bark", "mimeType": "application/zip", "buffer": archive})
    page.locator("#pattern-stats:not([hidden])").wait_for(state="attached")
    results()
    assert page.is_checked("#pattern-numbers")
    assert rows("objects") == objects

    tab("workflow")
    expand("cropping")
    page.fill("#input-crop-top", "1")
    page.once("dialog", lambda dialog: dialog.accept())
    activate("#btn-crop-margins")
    page.locator("#btn-crop-undo:enabled").wait_for(state="attached")
    assert page.locator("#pattern-stats[hidden]").count() == 1
    assert page.locator("#btn-pattern-summary[hidden]").count() == 1
    tab("workflow")
    activate("#btn-crop-undo")
    page.locator("#pattern-stats:not([hidden])").wait_for(state="attached")
    results()
    assert rows("objects") == objects
    # Exercise a separate hand-traced outline through the canvas. These
    # positions are CSS pixels around the fitted photo's centre.
    def mark(dx, dy):
        box = canvas.bounding_box()
        x = box["x"] + box["width"] / 2 + dx
        y = box["y"] + box["height"] / 2 + dy
        page.touchscreen.tap(x, y) if mobile else page.mouse.click(x, y)

    # The practice sample is available on an empty canvas. It supplies
    # its own scale and should work without running any fissure analysis.
    tab("workflow")
    activate("#btn-clear-image")
    expand("pattern")
    activate("#btn-pattern-practice")
    page.locator("#btn-run-pattern:enabled").wait_for(state="attached")
    tab("workflow")
    activate("#pattern-manual summary")
    activate("#btn-pattern-outline")
    for dx, dy in [(-55, -35), (55, -35), (55, 35), (-55, 35)]:
        mark(dx, dy)
    activate("#pattern-finish")
    count = page.locator("#pattern-stats .pattern-totals b").first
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
    activate("#btn-run-pattern")
    page.locator("#btn-review-pattern:not([hidden]):enabled").wait_for(state="attached")
    assert page.is_hidden("#pattern-review")
    assert not page.is_checked("#pattern-bands")
    tab("workflow")
    activate("#btn-review-pattern")
    expect(page.locator("#pattern-review .status-pending")).to_be_visible(timeout=30000)
    page.once("dialog", lambda dialog: dialog.accept())
    activate("#pattern-all")
    activate("#pattern-done")
    tab("results")
    expand("export")
    confirmed, inclusive = rows("summary")
    for record in (confirmed, inclusive):
        assert record["count"] == "24" and record["areaCm2"] == "80"
        assert record["bandCount"] == "4" and record["diamondCount"] == "8"
        assert record["ellipseCount"] == record["roundCount"] == "8"

    # Exercise the GitHub picker without depending on network availability or
    # API quotas. These are regression ranges for suggestions, not true counts.
    photos = [
        ("MCS 26 (3).jpg", "strips", 6, 9),
        ("B 26 (2).jpg", "warm", 250, 600),
        ("EH 15 (3).jpg", "warm", 150, 450),
        ("FNY 15 (2).jpg", "groups", 25, 70),
        ("ecetfa 17 (2).jpg", "groups", 25, 70),
    ]
    page.route("https://api.github.com/**", lambda route: route.abort())
    for name, method, lo, hi in (photos[:1] if mobile else photos):
        tab("workflow")
        activate("#btn-clear-image")
        expand("image-loading")
        activate("#btn-open-repo")
        expect(page.locator("#repo-patterns")).to_be_visible()
        assert page.is_hidden("#repo-rectified")
        item = page.get_by_role("button", name=name, exact=True)
        expect(item).to_have_attribute("aria-describedby", "repo-patterns")
        item.tap() if mobile else item.click()
        page.locator("#pattern-stats:not([hidden])").wait_for(state="attached")
        assert page.is_hidden("#modal-width-input")
        assert page.is_hidden("#pattern-review")
        assert not page.is_checked("#pattern-bands")
        tab("results")
        expand("export")
        reviewed, proposed = rows("summary")
        assert proposed["image"] == name and proposed["method"] == method, name
        assert abs(float(proposed["imageWidthPx"]) / float(proposed["pxPerCm"]) - 10) < 1e-6
        assert reviewed["count"] == "0" and proposed["pending"] == proposed["count"]
        assert lo <= int(proposed["count"]) <= hi, (name, proposed["count"])
        if method == "strips":
            assert float(proposed["transversePct"]) == 100
            assert float(proposed["medianLengthMm"]) > 35
            assert int(proposed["edgeCount"]) >= 3
        print(name, proposed["method"], proposed["count"], "suggestions", flush=True)

    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
        for phone in (False, True):
            exercise(browser, sys.argv[1], phone)
            print("Phone" if phone else "Desktop", "pattern checks passed", flush=True)
        browser.close()
