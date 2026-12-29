"""Check uncluttered controls and access to the manual on desktop and phone.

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
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)
    activate = page.tap if phone else page.click
    activate("#welcome-agree")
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
    expect(page.locator(".bark-figure img")).to_have_count(3)
    expect(page.locator('a[href="https://doi.org/10.3390/f16101586"]')).to_be_visible()
    activate(".modal.document .close")
    if phone and not page.is_visible("#tool-methods"):
        activate("#phone-more summary")
    activate("#tool-methods")
    expect(page.locator(".equation math")).to_have_count(58, timeout=12000)
    assert page.locator(".equation + p").count() == 58
    assert page.locator(".reader .modal-body").evaluate("el => el.scrollWidth <= el.clientWidth + 2")
    activate(".modal.document .close")
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path=shutil.which("chromium")) as browser:
            for phone in (False, True):
                exercise(browser, sys.argv[1], phone)
                print("Touch" if phone else "Mouse and keyboard", "help checks passed", flush=True)
