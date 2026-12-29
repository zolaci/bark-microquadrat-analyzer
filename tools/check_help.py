"""Check hover, keyboard and touch help in Chromium using Python Playwright.

Usage: python tools/check_help.py http://localhost:4173/
"""

import shutil
import sys

from playwright.sync_api import expect, sync_playwright


def exercise(browser, url, phone):
    page = browser.new_page(
        viewport={"width": 390, "height": 844} if phone else {"width": 1370, "height": 880},
        has_touch=phone, is_mobile=phone, locale="hu-HU" if phone else "en-US",
    )
    client = page.context.new_cdp_session(page) if phone else None
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)
    tip = page.get_by_role("tooltip")

    def activate(selector):
        page.tap(selector) if phone else page.click(selector)
        expect(tip).to_be_hidden()

    def ask(selector, phrase):
        control = page.locator(selector)
        if phone:
            control.scroll_into_view_if_needed()
            page.evaluate("() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(() => ok(true))))")
            box = control.bounding_box()
            client.send("Input.dispatchTouchEvent", {
                "type": "touchStart", "touchPoints": [{
                    "x": box["x"] + box["width"] / 2, "y": box["y"] + box["height"] / 2,
                }],
            })
            expect(tip).to_be_visible()
            client.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        else:
            control.hover()
        expect(tip).to_contain_text(phrase)
        expect(tip).to_be_in_viewport(ratio=0.99)

    # Reading help cannot give consent or activate the associated control.
    ask("#welcome-agree", "elfogadása" if phone else "Accept")
    expect(page.locator("#welcome-agree")).to_be_visible()
    activate("#welcome-agree")
    ask("#tool-demo", "munkamenet" if phone else "guided")
    assert not page.is_visible("#demo-dialog")
    activate("#tool-demo")
    ask('[data-demo="pattern"]', "10 cm")
    activate("#demo-exit")
    activate("#pattern-header")
    activate("#pattern-options summary")
    ask('[data-i18n="pattern.sensitivity"]', "halványabb" if phone else "fainter")
    ask('[data-i18n="pattern.examples"]', "újabb" if phone else "another")
    expect(page.locator("#pattern-useExamples")).to_be_checked()
    activate("#pattern-useExamples")
    expect(page.locator("#pattern-useExamples")).not_to_be_checked()
    activate('[data-section="analysis"] .section-header')
    ask('label[for="slider-kernel"]', "simítási" if phone else "smoothing")
    if not phone:
        ask("#slider-kernel", "smoothing")
        page.keyboard.press("Escape")
        expect(tip).to_be_hidden()
        page.focus("#slider-kernel")
        page.keyboard.press("Tab")
        expect(tip).to_contain_text("smaller")
        expect(page.locator("#slider-min-area")).to_have_attribute("aria-describedby", "control-help")
        page.keyboard.press("Escape")
        expect(tip).to_be_hidden()
        activate('[data-lang="hu"]')
        ask("#slider-kernel", "simítási")
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path=shutil.which("chromium")) as browser:
            for phone in (False, True):
                exercise(browser, sys.argv[1], phone)
                print("Touch" if phone else "Mouse and keyboard", "help checks passed", flush=True)
