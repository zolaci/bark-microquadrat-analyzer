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
    # Force the portable multi-select + ZIP path on all browsers.
    page.add_init_script("Object.defineProperty(window, 'showDirectoryPicker', {value: undefined})")
    page.set_default_timeout(30000)
    page.goto(url)
    activate = page.tap if mobile else page.click
    activate("#welcome-agree")
    with zipfile.ZipFile(Path(__file__).resolve().parents[1] / "tests/v53/geometry.bark") as sample:
        files = [fixture(page), {"name":"bark.png", "mimeType":"image/png", "buffer":sample.read("image.png")}]
    dialogs = []

    def accept(dialog):
        dialogs.append(dialog.message)
        dialog.accept()

    page.on("dialog", accept)
    for mode, area in [("pattern", "whole"), ("both", "ridge"), ("both", "fissure"), ("both", "whole"), ("fissure", None)]:
        print("Starting", mode, area, flush=True)
        with page.expect_file_chooser() as picker:
            activate("#btn-open-batch")
        assert picker.value.is_multiple()
        picker.value.set_files([files[1], {**files[1], "name": "features.png"}] if area == "fissure" else files)
        page.wait_for_selector("#modal-width-input")
        assert page.input_value("#modal-width-input") == "10"
        page.fill("#modal-width-input", "3.2")
        activate("#modal-ok")
        page.wait_for_selector("#batch-mode:enabled")
        page.select_option("#batch-mode", mode)
        expect(page.locator("#batch-mode")).to_have_value(mode)
        for selector, visible in [("#select-fissure-tone", mode != "pattern"),
                                  ("#pattern-area", mode != "fissure"), ("#btn-run-pattern", False)]:
            control = page.locator(selector)
            message = f"{mode}/{area}: {selector} should be {'visible' if visible else 'hidden'}"
            if visible:
                # The combined controls extend beyond a phone viewport.
                control.evaluate("el => el.scrollIntoView({block: 'center'})")
                try:
                    expect(control, message).to_be_visible()
                except AssertionError:
                    layout = control.evaluate("""el => {
                        const rows = [];
                        for (; el && el.id !== 'app-layout'; el = el.parentElement) {
                            const style = getComputedStyle(el);
                            rows.push([el.id || el.className, style.display, style.visibility,
                                       el.offsetWidth, el.offsetHeight, el.inert]);
                        }
                        return rows;
                    }""")
                    raise AssertionError((message, layout, errors, dialogs[-2:])) from None
            else:
                expect(control, message).to_be_hidden()
        assert page.locator("#left-panel-content").evaluate("el => el.scrollWidth <= el.clientWidth + 1")
        run = page.locator("#batch-actions #btn-run-analysis")
        if mode != "pattern":
            expect(run).to_be_disabled()
            page.select_option("#select-fissure-tone", "Mixed (Dark & Reddish-brown)")
        if area:
            ridge = page.locator("#pattern-area option[value=ridge]")
            assert ridge.evaluate("el => el.disabled") == (mode == "pattern"), (errors, ridge.evaluate("el=>el.outerHTML"))
            page.select_option("#pattern-area", area)
            if mobile and mode == "both" and area == "ridge":
                # Returning from the preview must also restore controls nested
                # inside the second section, including the selected area.
                activate("#phone-nav [data-page=image]")
                expect(page.locator("#pattern-area")).to_be_hidden()
                expect(page.locator("#main-canvas")).to_be_visible()
                activate("#phone-nav [data-page=workflow]")
                expect(page.locator("#select-fissure-tone")).to_be_visible()
                expect(page.locator("#pattern-area")).to_be_visible()
                expect(page.locator("#pattern-area")).to_have_value(area)
            activate("#pattern-options summary")
            assert page.is_hidden("#pattern-useExamples")
            page.fill("#pattern-axisDeg", "8")
            page.fill("#pattern-sensitivity", "42")
            activate("#pattern-options summary")
        expect(run).to_be_enabled(timeout=20000)
        parts = []
        if mode == "both" and area == "ridge":
            activate("#btn-run-analysis")
            expect(page.locator("#batch-mode")).to_be_disabled()
            activate("#btn-run-analysis")
            page.wait_for_selector("#btn-batch-download:not(.hidden)")
            assert page.input_value("#pattern-area") == "ridge"
            assert page.input_value("#pattern-axisDeg") == "8"
            if not mobile:
                # A paused download must retire only the saved part. The
                # phone path keeps the ZIP open across Stop and Continue.
                with page.expect_download() as partial:
                    activate("#btn-batch-download")
                parts.append(partial.value)
                expect(page.locator("#btn-batch-download")).to_be_hidden()
                expect(run).to_be_enabled()
        with page.expect_download(timeout=90000) as downloaded:
            activate("#btn-run-analysis")
        parts.append(downloaded.value)
        page.wait_for_selector("#batch-options", state="hidden")
        assert page.is_hidden("#batch-actions") and page.is_visible("#single-actions #btn-run-analysis")
        print(dialogs[-1], flush=True)
        files_in_zip = {}
        for index, part in enumerate(parts, 1):
            if len(parts) > 1:
                assert part.suggested_filename == f"bark-results-{index}.zip"
            with zipfile.ZipFile(part.path()) as archive:
                assert len(archive.namelist()) == 4 // len(parts), (archive.namelist(), dialogs)
                for member in archive.namelist():
                    assert member not in files_in_zip
                    files_in_zip[member] = archive.read(member)
        for name in ("bark", "features"):
            record = row(files_in_zip[name + ".csv"])
            assert record["Image_Name"] == name + ".png"
            assert ("Analysis_Status" in record) == (mode != "pattern")
            assert ("Pattern_count" in record) == bool(area)
            with zipfile.ZipFile(io.BytesIO(files_in_zip[name + ".bark"])) as saved:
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
                joint, expected = files_in_zip[name + ".bark"], record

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
