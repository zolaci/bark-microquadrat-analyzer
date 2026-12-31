"""Inspect the real combined samples and saved measurement domains in Chromium."""
import json
import shutil
import sys
import zipfile
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


def exercise(browser, url, species, area, phone):
    page = browser.new_page(viewport={"width": 390, "height": 844} if phone else {"width": 1440, "height": 944},
                            locale="hu-HU" if phone else "de-DE", has_touch=phone, is_mobile=phone)
    page.set_default_timeout(90000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: print(m.text[:300]) if m.type == "error" and "Failed to load" not in m.text else None)
    page.on("request", lambda request: errors.append(request.url) if "github.com/" in request.url or "githubusercontent.com/" in request.url else None)
    page.goto(url)
    activate = page.tap if phone else page.click

    def tab(name):
        if phone:
            activate(f'#phone-nav [data-page="{name}"]')

    def expand(name):
        button = page.locator(f'[data-section="{name}"] .section-header')
        if button.get_attribute('aria-expanded') == 'false':
            button.tap() if phone else button.click()

    expect(page.locator("html")).to_have_attribute("lang", "hu" if phone else "en")
    expect(page.locator(".welcome blockquote")).to_have_text("Zoltán L., Batári B., Szarvas G., Korda M. (2027): Bark Microquadrat Analyzer 1.0.")
    activate("#welcome-agree")
    tab("workflow")
    expand("image-loading")
    activate("#btn-open-repo")
    sample = next((Path(__file__).resolve().parents[1] / "test_images").glob(species + "*.jpg"))
    label, diameter = sample.stem.split('_DBH_')
    label = label.replace('_', ' ').replace('Gingko', 'Ginkgo')
    item = page.get_by_role("button", name=f"{label}, DBH={diameter.split('_')[0]} cm", exact=True)
    assert not page.locator('.repo-list .folder, .repo-path, #btn-continue-pattern').count()
    assert not page.locator('#repo-status').inner_text()
    assert all('_' not in s for s in page.locator('.repo-list button').all_text_contents())
    expect(item).to_have_attribute("aria-describedby", "repo-combined" if area else "repo-rectifiedSamples")
    item.tap() if phone else item.click()
    page.locator("#btn-run-analysis:enabled").wait_for(state="attached")
    tab("workflow")
    assert page.is_hidden("#pattern-stats")
    expect(page.locator("#select-fissure-tone")).to_have_value("Reddish-brown" if area else "Light")
    activate("#btn-run-analysis")
    page.locator("#btn-export-csv-panel:enabled").wait_for(state="attached")
    if species == "Betula":
        expand("analysis")
        activate("#btn-metadata")
        expect(page.locator(".modal-header")).to_have_text("Metadata")
        page.fill("#meta-dbh", "35,5")
        expect(page.locator("#meta-circ")).to_have_value("111.53")
        page.fill("#meta-circ", "100")
        expect(page.locator("#meta-dbh")).to_have_value("31.83")
        page.keyboard.press("Escape")
        page.keyboard.press("Enter")
        page.hover(".modal-header")
        page.mouse.down()
        page.mouse.move(12, 12)
        page.mouse.up()
        page.mouse.click(12, 12)
        activate("#meta-save")
        activate("#btn-metadata")
        expect(page.locator("#meta-circ")).to_have_value("100")
        activate("#meta-cancel")

        expand("view-overlays")
        vx = page.locator("#toggle-vx")
        vx.check()
        toggle = page.locator("#btn-toggle-all-overlays")
        toggle.click()
        expect(toggle).to_have_text("Show all overlays")
        expect(vx).to_be_checked()
        expect(page.locator("#toggle-fissures")).not_to_be_checked()
        vx.uncheck()
        toggle.click()
        expect(toggle).to_have_text("Hide all overlays")
        expect(vx).not_to_be_checked()
        expect(page.locator("#toggle-fissures")).to_be_checked()
    if area:
        tab("workflow")
        activate("#pattern-header")
        expect(page.locator("#pattern-area")).to_have_value(area)
        expect(page.locator("#pattern-target")).to_have_value("warmLenticel" if area == "fissure" else "acrossLenticel")
        activate("#btn-run-pattern")
        page.locator("#pattern-stats:not([hidden])").wait_for(state="attached")
        activate("#tool-inspect")
        expect(page.locator("#tool-inspect")).to_have_attribute("aria-pressed", "true")
        activate("#pattern-done")
        if species == "Betula":
            # A combined session must remember the visible layers on reopening.
            activate("#view-fissure")
    tab("results")
    expand("export")
    with page.expect_download() as downloaded:
        activate("#btn-export-session")
    with zipfile.ZipFile(downloaded.value.path()) as archive:
        data = json.loads(archive.read("session.json"))
        summary = data["summary"]
        assert summary["Segmentation_Version"] == "1.0-r7", summary["Segmentation_Version"]
        assert summary["Total_Fissures"] > 0
        if area:
            pattern = data["pattern_summary"]
            assert pattern["Pattern_area"] == area and pattern["Pattern_count"] > 0
            key = "Ridge_Area_cm2" if area == "ridge" else "Total_Fissure_Area_cm2"
            assert abs(summary[key] - pattern["Pattern_areaCm2"]) < 1e-6
        print(species, area, summary["Total_Fissures"], data.get("pattern_summary", {}).get("Pattern_count"), flush=True)
    if species == "Betula":
        assert data["analysis_view"] == "fissure"
        activate("#btn-clear-image")
        page.set_input_files("#file-input-session", {
            "name": "birch.bark", "mimeType": "application/zip", "buffer": downloaded.value.path().read_bytes(),
        })
        page.locator("#pattern-stats:not([hidden])").wait_for(state="attached")
        expect(page.locator("#view-fissure")).to_have_attribute("aria-pressed", "true")
        expect(page.locator('[data-section="analysis"] .section-header')).to_have_attribute("aria-expanded", "true")
        expect(page.locator("#btn-review-pattern")).to_be_enabled()
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path=shutil.which("chromium")) as browser:
            for species, area, phone in [('Betula', 'ridge', False), ('Broussonetia', 'fissure', True),
                                         ('Ulmus', 'ridge', True), ('Gingko', None, False)]:
                exercise(browser, sys.argv[1], species, area, phone)
