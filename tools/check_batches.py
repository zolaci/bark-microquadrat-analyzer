"""Run browser batch checks against a production build, e.g. python tools/check_batches.py http://localhost:4173/."""
import argparse
import csv
import io
import json
from pathlib import Path
import shutil
import traceback
import zipfile

from playwright.sync_api import expect, sync_playwright
from check_patterns import fixture


def row(data):
    record, = csv.DictReader(io.StringIO(data.decode("utf-8-sig")))
    return record


def check_batch(browser, url, mobile, *, device=None):
    page = browser.new_page(
        **(device or dict(viewport={"width": 390, "height": 844} if mobile else {"width": 1400, "height": 940},
                          has_touch=mobile, is_mobile=mobile)),
        locale="hu-HU" if mobile else "en-US",
    )
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda m: print(m.text[:300]) if m.type == "error" else None)
    downloads = []
    page.on("download", lambda file: downloads.append(file))
    page.on("dialog", lambda dialog: dialog.accept())
    page.set_default_timeout(15000)
    page.goto(url)
    activate = page.tap if mobile else page.click
    activate("#welcome-agree")
    with zipfile.ZipFile(Path(__file__).resolve().parents[1] / "tests/v53/geometry.bark") as sample:
        files = [fixture(page), {"name":"bark.png", "mimeType":"image/png", "buffer":sample.read("image.png")}]

    def navigate(tab):
        if mobile:
            activate("#phone-nav [data-page=" + tab + "]")

    def expand(section):
        header = f"[data-section={section}] .section-header"
        if page.get_attribute(header, "aria-expanded") == "false":
            activate(header)

    def perform(selector, count=0):
        downloads.clear()
        activate(selector)
        page.wait_for_selector("#batch-done", timeout=90000)
        issues = page.inner_text("#file-progress .issues")
        assert "2" in page.inner_text("#file-progress [role=status]"), (issues, errors)
        buttons = page.locator("#file-progress .downloads button")
        assert buttons.count() == count, (issues, errors)
        if count:
            page.wait_for_timeout(250)
            for button in buttons.all():
                if button.inner_text() not in [file.suggested_filename for file in downloads]:
                    button.click()
                    page.wait_for_timeout(500)
        activate("#batch-done")
        results = {file.suggested_filename: file.path().read_bytes() for file in downloads}
        assert len(results) == count, (list(results), issues, errors)
        return results

    expect(page.locator("#btn-batch-fissure")).to_be_hidden()
    for mode, area in [("pattern", "whole"), ("both", "ridge"), ("both", "fissure"), ("both", "whole"), ("fissure", None)]:
        print("Starting", mode, area, flush=True)
        navigate("workflow")
        expand("image-loading")
        with page.expect_file_chooser() as picker:
            activate("#btn-load-rectified-panel")
        assert picker.value.is_multiple()
        picker.value.set_files([files[1], {**files[1], "name": "features.png"}] if area == "fissure" else files)
        page.fill("#modal-width-input", "3.2")
        activate("#modal-ok")
        page.wait_for_selector("#file-next:enabled", state="attached")
        page.wait_for_selector("#app-layout:not([inert])", state="attached")
        navigate("workflow")
        if mode != "pattern":
            expand("analysis")
            expect(page.locator("#btn-batch-fissure")).to_be_disabled()
            page.select_option("#select-fissure-tone", "Mixed (Dark & Reddish-brown)")
            expect(page.locator("#btn-run-analysis")).to_be_enabled(timeout=20000)
            perform("#btn-batch-fissure")
        if area:
            expand("pattern")
            expect(page.locator("#btn-run-pattern")).to_be_enabled()
            assert not page.locator("#batch-combined, #pattern-target option[value=plate]").count()
            ridge = page.locator("#pattern-area option[value=ridge]")
            assert ridge.evaluate("el => el.disabled") == (mode == "pattern")
            page.select_option("#pattern-area", area)
            activate("#pattern-options summary")
            page.fill("#pattern-axisDeg", "8")
            page.fill("#pattern-sensitivity", "42")
            activate("#pattern-options summary")
            perform("#btn-batch-pattern")
        navigate("results")
        expand("batch-export")
        grid = page.locator("#collection-export .btn-group")
        expect(grid).to_be_visible()
        assert grid.evaluate("""el => {
            const boxes = Array.from(el.children, b => b.getBoundingClientRect());
            const [a,b,c,d] = boxes;
            return boxes.every(r => Math.abs(r.width-a.width)<1 && Math.abs(r.height-a.height)<1) &&
                a.top === b.top && c.top === d.top && a.left === c.left && b.left === d.left &&
                a.right <= b.left && a.bottom <= c.top && el.scrollWidth <= el.clientWidth+1;
        }""")
        files_out = perform("#btn-all-csv", 2)
        files_out.update(perform("#btn-all-bark", 2))
        if mode == "both" and area == "ridge":
            pngs = perform("#btn-all-png", 2)
            assert all(data.startswith(b"\x89PNG") for data in pngs.values())
            assert len(set(pngs.values())) == 2
            merged = perform("#btn-merged-csv", 1)["bark-merged.csv"]
            rows = list(csv.DictReader(io.StringIO(merged.decode("utf-8-sig"))))
            assert [r["Image_Name"] for r in rows] == ["features.png", "bark.png"]
            navigate("image")
            activate("#file-next")
            expect(page.locator("#file-number")).to_have_text("2 / 2")
            activate("#file-prev")
            expect(page.locator("#file-number")).to_have_text("1 / 2")
        for name in ("bark", "features"):
            record = row(files_out[name + "_results.csv"])
            assert record["Image_Name"] == name + ".png"
            assert ("Analysis_Status" in record) == (mode != "pattern")
            assert ("Pattern_count" in record) == bool(area)
            with zipfile.ZipFile(io.BytesIO(files_out[name + "_session.bark"])) as saved:
                data = json.loads(saved.read("session.json"))
                assert data["original_path"] == name + ".png"
                assert ("pattern_summary" in data) == bool(area)
                if area:
                    summary = data["pattern_summary"]
                    assert summary["Pattern_count"] == int(record["Pattern_count"])
                    assert summary["Pattern_axisDeg"] == 8 and summary["Pattern_sensitivity"] == 42
                    assert summary["Pattern_area"] == area == record["Pattern_area"]
                    assert data["pattern_analysis"]["run"]["examples"] == []
                    assert not data["pattern_analysis"]["settings"]["useExamples"]
                    key = {"ridge": "Ridge_Area_cm2", "fissure": "Total_Fissure_Area_cm2"}.get(area, "Image_Area_cm2")
                    assert abs(float(record[key]) - float(record["Pattern_areaCm2"])) < 1e-7
                    if area in ("fissure", "ridge"):
                        assert area + "_mask.png" in saved.namelist() and data["pattern_layers"]["areaLayer"]
                    if mode == "pattern":
                        assert data["analysis_status"] == "not_run"
                        assert "fissure_mask.png" not in saved.namelist()
            if mode == "both" and area == "ridge" and name == "features":
                joint, expected = files_out[name + "_session.bark"], record

    page.set_input_files("#file-input-session", {"name":"features.bark", "mimeType":"application/zip", "buffer":joint})
    page.locator("#pattern-stats:not([hidden])").wait_for(state="attached")
    if mobile:
        activate("#phone-nav [data-page=results]")
    export = page.locator("[data-section=export] .section-header")
    if export.get_attribute("aria-expanded") == "false":
        activate("[data-section=export] .section-header")
    with page.expect_download() as save:
        activate("#btn-export-csv-panel")
    assert row(save.value.path().read_bytes()) == expected
    expect(page.locator("#collection-export")).to_be_hidden()
    expect(page.locator("#file-switcher")).to_be_hidden()

    # A rectified photo and a saved session may have different scales.
    # Run only the second photo, switch twice, and compare the first CSV.
    page.set_input_files("#file-input-rectified", [
        {"name": "features.bark", "mimeType": "application/zip", "buffer": joint}, files[1],
    ])
    page.fill("#modal-width-input", "10")
    activate("#modal-ok")
    expect(page.locator("#file-number")).to_have_text("1 / 2")
    navigate("image")
    activate("#file-next")
    expect(page.locator("#file-number")).to_have_text("2 / 2")
    navigate("workflow")
    expand("pattern")
    expect(page.locator("#btn-review-pattern")).to_be_hidden()
    activate("#btn-run-pattern")
    page.wait_for_selector("#btn-review-pattern:not([hidden])", state="attached")
    navigate("image")
    activate("#file-prev")
    expect(page.locator("#file-number")).to_have_text("1 / 2")
    navigate("results")
    expand("export")
    with page.expect_download() as save:
        activate("#btn-export-csv-panel")
    assert row(save.value.path().read_bytes()) == expected
    navigate("image")
    activate("#file-next")
    expect(page.locator("#file-number")).to_have_text("2 / 2")
    navigate("workflow")
    expand("pattern")
    expect(page.locator("#btn-review-pattern")).to_be_visible()

    # Choose across sample categories without automatically running either pass.
    expand("image-loading")
    activate("#btn-open-repo")
    activate("#repo-select")
    activate("#repo-patterns + button")
    activate("#repo-select")
    expect(page.locator("#repo-load")).to_be_hidden()
    assert not page.locator(".repo-list [aria-pressed]").count()
    activate("#repo-select")
    expect(page.locator("#repo-load")).to_be_disabled()
    for group in ("patterns", "combined"):
        activate(f"#repo-{group} + button")
    activate("#repo-load")
    expect(page.locator("#file-number")).to_have_text("1 / 2")
    navigate("image")
    canvas = page.locator("#main-canvas").bounding_box()
    for button in ("#file-next", "#file-prev"):
        box = page.locator(button).bounding_box()
        assert min(box["width"], box["height"]) >= (72 if mobile else 64)
        assert box["y"] >= canvas["y"] + canvas["height"] - 1
    first = page.get_attribute("#file-number", "title")
    activate("#file-next")
    expect(page.locator("#file-number")).to_have_text("2 / 2")
    assert page.get_attribute("#file-number", "title") != first
    expect(page.locator("#btn-export-csv-panel")).to_be_disabled()
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--phone", choices=("chromium", "webkit"))
    args = parser.parse_args()
    with sync_playwright() as pw:
        if args.phone:
            profile = "iPhone 13" if args.phone == "webkit" else "Pixel 5"
            browser = getattr(pw, args.phone).launch()
            try:
                check_batch(browser, args.url, True, device=pw.devices[profile])
            except Exception:
                print("::error::" + traceback.format_exc().replace("%", "%25").replace("\n", "%0A")[:2400])
                raise
        else:
            browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
            for phone in (False, True):
                check_batch(browser, args.url, phone)
                print("Phone" if phone else "Desktop", "batch checks passed", flush=True)
        browser.close()
