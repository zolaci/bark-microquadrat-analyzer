"""Check uncluttered controls and access to the manual on desktop and phone.

Usage: python tools/check_help.py http://localhost:4173/
"""

import shutil
import sys

from playwright.sync_api import expect, sync_playwright


def language_preferences(browser, url):
    page = browser.new_page(locale="en-US")
    page.add_init_script("""Object.defineProperty(navigator, 'languages',
        {get: () => ['en-US', 'hu-HU']})""")
    page.goto(url)
    expect(page.locator("#welcome-agree")).to_have_text("Elfogadom")
    page.click("#welcome-language")
    page.click("#welcome-agree")
    expect(page.locator("html")).to_have_attribute("lang", "en")
    expect(page.locator("[data-section=analysis] .section-header")).to_contain_text("Fissure analysis")
    page.close()


def exercise(browser, url, phone):
    page = browser.new_page(
        viewport={"width": 390, "height": 844} if phone else {"width": 1370, "height": 880},
        has_touch=phone, is_mobile=phone, locale="hu-HU" if phone else "en-US",
    )
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)
    activate = page.tap if phone else page.click
    lang = "hu" if phone else "en"
    expect(page.locator("html")).to_have_attribute("lang", lang)
    initial = page.locator("#welcome-agree").inner_text()
    activate("#welcome-language")
    expect(page.locator("#welcome-agree")).not_to_have_text(initial)
    expect(page.locator("html")).to_have_attribute("lang", "en" if phone else "hu")
    activate("#welcome-language")
    expect(page.locator("#welcome-agree")).to_have_text(initial)
    activate("#welcome-agree")
    expect(page.locator('[data-section="analysis"] .section-header')).to_have_attribute("aria-expanded", "false")
    expect(page.locator("#select-fissure-tone")).to_be_hidden()
    assert page.locator("#tools button").evaluate_all(
        "buttons => buttons.every(button => button.getAttribute('aria-label')?.trim())")
    if not phone:
        page.hover("#tool-demo")
        expect(page.get_by_role("tooltip")).to_have_text("Guided demo")
    activate("#tool-demo")
    expect(page.get_by_role("tooltip")).to_have_count(0)
    if phone:
        expect(page.locator('[data-demo="analysis"] svg')).to_have_css("width", "42px")
    activate("#demo-exit")
    activate("#pattern-header")
    expect(page.locator("#pattern-instruction")).to_be_hidden()
    expect(page.locator("#pattern-area option:checked")).to_have_text("Mikrokvadrát" if phone else "Microquadrat")
    activate("#pattern-options summary")
    expect(page.locator(".control-help-hint")).to_have_count(0)
    label = page.locator('[data-i18n="pattern.sensitivity"]')
    if phone:
        label.scroll_into_view_if_needed()
        box = label.bounding_box()
        client = page.context.new_cdp_session(page)
        client.send("Input.dispatchTouchEvent", {
            "type": "touchStart", "touchPoints": [{
                "x": box["x"] + box["width"] / 2, "y": box["y"] + box["height"] / 2,
            }],
        })
        page.wait_for_timeout(800)
        expect(page.get_by_role("tooltip")).to_have_count(0)
        client.send("Input.dispatchTouchEvent", {"type": "touchCancel", "touchPoints": []})
        activate("#phone-more summary")
    else:
        label.hover()
        page.wait_for_timeout(600)
        expect(page.get_by_role("tooltip")).to_have_count(0)
        page.focus("#pattern-sensitivity")
        page.keyboard.press("Tab")
        expect(page.locator("#pattern-axisDeg")).to_be_focused()
        expect(page.get_by_role("tooltip")).to_have_count(0)
    activate("#tool-help")
    expect(page.locator(".modal.document select")).to_be_visible()
    assert page.locator(".modal.document h3").count() > 5
    expect(page.locator(".bark-key img")).to_have_count(5)
    expect(page.locator(".bark-figure a img")).to_have_count(19)
    page.locator(".reader img").evaluate_all("""images => Promise.all(images.map(img => {
      img.loading = 'eager';
      return img.decode();
    }))""")
    assert page.locator(".reader .modal-body").evaluate("el => el.scrollWidth <= el.clientWidth + 2")
    page.locator(".reader select").select_option("1")
    expect(page.locator(".reader h3").nth(1)).to_be_in_viewport()
    assert page.locator(".reader .bark-figure").first.evaluate(
        "el => el.children[0].offsetTop === el.children[1].offsetTop") == (not phone)
    assert page.locator('.reader details[open]').count() == 1
    assert page.locator('.reader figcaption em').count() >= 11
    page.locator('.reader details[open] summary').first.click()
    expect(page.locator('.reader details[open]')).to_have_count(0)
    page.locator('.reader select').select_option('12')
    expect(page.locator('a[href="https://doi.org/10.3390/f16101586"]')).to_be_visible()
    activate(".modal.document .close")
    if phone and not page.is_visible("#tool-methods"):
        activate("#phone-more summary")
    activate("#tool-methods")
    expect(page.locator(".equation math")).to_have_count(60, timeout=12000)
    assert page.locator(".equation + p").count() == 60
    assert page.locator(".reader .modal-body").evaluate("el => el.scrollWidth <= el.clientWidth + 2")
    activate(".modal.document .close")
    if phone and not page.is_visible("#tool-about"):
        activate("#phone-more summary")
    activate("#tool-about")
    expect(page.locator(".modal.document")).not_to_contain_text("PhD")
    for credit in ["GPT 6.3. Astra", "Zoltán L.", "Batári B.", "Szarvas G.", "Korda M."]:
        expect(page.locator(".modal.document")).to_contain_text(credit)
    activate(".modal.document .close")
    if phone and not page.is_visible("#tool-cite"):
        activate("#phone-more summary")
    activate("#tool-cite")
    expect(page.locator(".citations section")).to_have_count(4)
    for name, ext in (("BibTeX", "bib"), ("EndNote", "enw"), ("RIS", "ris")):
        with page.expect_download() as save:
            page.get_by_role("button", name=name, exact=True).click()
        assert save.value.suggested_filename.endswith("." + ext)
        data = save.value.path().read_text(encoding="utf-8")
        assert "Batári" in data and "Korda" in data and "2027" in data
    assert page.locator(".citations").evaluate("el => el.scrollWidth <= el.clientWidth + 2")
    activate(".modal.document .close")
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path=shutil.which("chromium")) as browser:
            language_preferences(browser, sys.argv[1])
            for phone in (False, True):
                exercise(browser, sys.argv[1], phone)
                print("Touch" if phone else "Mouse and keyboard", "help checks passed", flush=True)
