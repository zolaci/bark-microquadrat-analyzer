"""Run after npm run build with Selenium 4 and a native browser driver.

python tools/check_browsers.py firefox|edge|safari
The local server serves dist only. No user files or external services are used.
"""
import base64
import csv
import functools
import http.server
import io
import json
import os
from pathlib import Path
import sys
import threading
import zipfile

from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as conditions
from selenium.webdriver.support.ui import WebDriverWait

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / 'tests/v53/geometry.bark'


def launch(name):
    if name == 'safari':
        return webdriver.Safari()
    if name == 'firefox':
        options = webdriver.FirefoxOptions()
        options.add_argument('-headless')
        if os.getenv('SE_FIREFOX_PATH'):
            options.binary_location = os.environ['SE_FIREFOX_PATH']
        return webdriver.Firefox(options=options)
    if name == 'edge':
        options = webdriver.EdgeOptions()
        options.add_argument('--headless=new')
        return webdriver.Edge(options=options)
    raise ValueError(name)


class Checks:
    def __init__(self, driver):
        self.driver = driver
        self.js = driver.execute_script
        self.wait = WebDriverWait(driver, 90)
        self.step = 'startup'

    def until(self, condition):
        self.step = condition
        print(self.step, flush=True)
        return self.wait.until(lambda _: self.js('return ' + condition))

    def click(self, selector):
        self.step = 'click ' + selector
        print(self.step, flush=True)
        el = self.wait.until(conditions.element_to_be_clickable((By.CSS_SELECTOR, selector)))
        el.click()

    def load(self, name, data, picker=None):
        # SafariDriver cannot interact with the platform file picker.
        self.js("""
            const input = document.getElementById(arguments[0]), transfer = new DataTransfer();
            const bytes = Uint8Array.from(atob(arguments[2]), c => c.charCodeAt(0));
            transfer.items.add(new File([bytes], arguments[1], {type: arguments[3]}));
            input.files = transfer.files;
            input.dispatchEvent(new Event('change', {bubbles:true}));
        """, picker or ('file-input-session' if name.endswith('.bark') else 'file-input'), name,
                base64.b64encode(data).decode(), 'image/png' if name.endswith('.png') else 'application/zip')

    def export(self, button, suffix):
        self.js("delete document.documentElement.dataset.exported")
        self.click('#btn-export-' + button)
        self.step = f'read {suffix} download'
        content = WebDriverWait(self.driver, 20).until(
            lambda _: self.js("return document.documentElement.dataset.exported"))
        result = json.loads(content)
        if 'error' in result:
            raise RuntimeError(result['error'])
        assert result['name'].endswith(suffix), result['name']
        return base64.b64decode(result['content'])

    def row(self):
        data = self.export('csv-panel', '.csv')
        row, = csv.DictReader(io.StringIO(data.decode('utf-8-sig')))
        assert row['Analysis_Status'] == 'ok', row
        assert not any('median' in k.lower() or 'iqr' in k.lower() for k in row)
        return row

    def sessions(self):
        # Read the actual export bytes before the OS download dialog.
        self.js("""
            document.addEventListener('click', event => {
                const link = event.target.closest('a[download]');
                if (!link) return;
                event.preventDefault();
                const report = result => document.documentElement.dataset.exported = JSON.stringify(result);
                const reader = new FileReader();
                reader.onload = () => report({
                    name:link.download, content:reader.result.split(',')[1]
                });
                reader.onerror = () => report({error:String(reader.error)});
                fetch(link.href).then(r => r.blob()).then(b => reader.readAsDataURL(b))
                    .catch(e => report({error:String(e)}));
            }, true);
        """)
        self.load('geometry.bark', FIXTURE.read_bytes())
        self.until("document.querySelector('#tool-inspect:enabled')")
        row = self.row()
        assert row['Measured_Depths_Count'] == '2' and row['Species'] == 'Tölgy', row
        assert self.export('canvas', '.png').startswith(b'\x89PNG\r\n\x1a\n')

        # Exercise the pattern worker, then add a known centre regardless of
        # how many candidates the fissure fixture contains.
        self.click('[data-section="pattern"] .section-header')
        self.click('#btn-run-pattern')
        self.click('#btn-review-pattern')
        self.click('#pattern-add')
        self.click('#main-canvas')
        self.until("document.querySelector('#pattern-review .status-accepted')")
        self.click('#pattern-done')
        self.click('[data-section="analysis"] .section-header')
        total = "document.querySelector('#stats-content + #pattern-stats:not([hidden]) dd')?.textContent"
        count = self.until(total)
        archive = self.export('session', '.bark')
        with zipfile.ZipFile(io.BytesIO(archive)) as saved:
            session = json.loads(saved.read('session.json'))
            assert len(session['fissure_depth_records']) == 2
            assert session['pattern_analysis']['objects'][-1]['source'] == 'manual'
        self.click('#btn-clear-image')
        self.load('saved.bark', archive)
        self.until("document.querySelector('#tool-inspect:enabled')")
        assert self.until(total) == count, 'Pattern count changed on reopen'
        both = self.row()
        assert {k:both[k] for k in row} == row, 'Fissure values changed on reopen'
        assert both['Pattern_count'] == count and both['Pattern_accepted'] == '1'
        print('Combined pattern and fissure session, PNG and combined CSV passed', flush=True)

        self.click('#btn-clear-image')
        with zipfile.ZipFile(FIXTURE) as source:
            self.load('image.png', source.read('image.png'))
        self.until("document.querySelector('#btn-set-scale:enabled')")
        header = '[data-section="rectification"] .section-header'
        if self.driver.find_element(By.CSS_SELECTOR, header).get_attribute('aria-expanded') == 'false':
            self.click(header)
        self.until("document.querySelector('#btn-run-pattern:disabled')")
        self.click('#btn-set-scale')
        self.js("document.querySelector('#modal-width-input').value='3'")
        self.click('#modal-ok')
        self.until("document.querySelector('#btn-run-pattern:enabled')")
        self.js("""
            const tone = document.querySelector('#select-fissure-tone');
            tone.value='Mixed (Dark & Reddish-brown)';
            tone.dispatchEvent(new Event('change', {bubbles:true}));
            const sides = document.querySelector('#check-analyze-sides');
            if (!sides.checked) sides.click();
        """)
        self.click('#btn-run-analysis')
        self.until("document.querySelector('#tool-inspect:enabled')")
        fresh = self.row()
        assert fresh['Segmentation_Version'] == '1.0-r7' and fresh['Side_Analysis'] == 'True', fresh
        assert fresh['Scale_px_per_cm'] == '100' and int(fresh['Total_Fissures']) > 0, fresh
        print('Calibrated PNG and mixed-tone analysis with sides passed', flush=True)

    def next_step(self):
        self.driver.switch_to.default_content()
        self.click('#demo-next')
        self.driver.switch_to.frame('demo-workspace')

    def demo_choice(self, control, value):
        self.until(f"document.querySelector('#{control}.demo-target, .demo-target #{control}')")
        self.js("""
            const select = document.getElementById(arguments[0]);
            select.value = arguments[1];
            select.dispatchEvent(new Event('change', {bubbles:true}));
        """, control, value)

    def demo(self, kind):
        self.click('#tool-demo')
        self.click(f'[data-demo="{kind}"]')
        self.until("document.querySelector('#demo-workspace.ready')")
        self.next_step()
        if kind == 'rectification':
            for _ in range(2):
                self.click('#btn-rect-draw-line.demo-target')
                for mm in [0, 50, 100]:
                    self.click(f'#demo-pin[value="{mm}"]')
                self.next_step()
                self.click('#btn-rect-edit-points')
                self.click('#demo-checked')
                self.until("document.querySelector('#demo-edited:enabled')?.textContent.includes('101')")
                self.click('#demo-edited')
                self.click('#btn-rect-calibrate')
                for mm in [40, 50]:
                    self.click(f'#demo-pin[value="{mm}"]')
                self.until("document.querySelector('#modal-calib-input[readonly]')?.value === '1'")
                self.until(r"/\b10\b/.test(document.querySelector('.modal-body:has(#modal-calib-input) .info-placeholder').textContent)")
                self.click('#modal-calib-ok')
            self.click('#btn-rect-execute')
            self.next_step()
            self.until("document.querySelector('#input-crop-top').value === '29' && document.querySelector('#input-crop-bottom').value === '13'")
            self.click('#btn-crop-margins.demo-target')
            self.until("document.querySelector('#btn-crop-undo:enabled')")
            self.next_step()
        elif kind == 'pattern':
            self.click('#pattern-header.demo-target')
            self.click('#btn-run-pattern.demo-target')
            self.next_step()
            self.click('#tool-inspect.demo-target')
            self.click('#pattern-review.demo-target #pattern-accept')
            self.click('#pattern-done')
            self.until("document.querySelector('#pattern-stats.demo-target')")
            self.next_step()
            self.until("document.querySelector('#btn-export-csv-panel:enabled:not([hidden])')")
        else:
            self.demo_choice('select-fissure-tone',
                             'Reddish-brown' if kind == 'combined' else 'Mixed (Dark & Reddish-brown)')
            self.next_step()
            self.click('label.demo-target:has(#check-analyze-sides)')
            self.click('#btn-run-analysis.demo-target')
            self.next_step()
            if kind == 'combined':
                self.click('#pattern-header.demo-target')
                self.demo_choice('pattern-area', 'ridge')
                self.demo_choice('pattern-target', 'acrossLenticel')
                self.click('#btn-run-pattern.demo-target')
                self.next_step()
                self.until("document.querySelector('#tool-inspect.demo-target')")
                self.next_step()
                self.until("document.querySelector('#pattern-stats.demo-target + #stats-content:not(.hidden)')")
                self.next_step()
            else:
                self.click('label:has(#toggle-vx)')
                self.click('#tool-inspect.demo-target')
                self.click('#main-canvas.demo-target')
                self.next_step()
                self.until("document.querySelector('#stats-content').textContent.includes('for_analysis.png')")
                self.next_step()
        self.until("document.querySelector('#export-controls.demo-target')")
        self.driver.switch_to.default_content()
        self.click('#demo-next')
        self.until("!document.querySelector('#demo-dialog')")
        print(kind, 'demo passed', flush=True)

    def compact(self):
        # Exercise the responsive layout in the native engine. Touch gestures
        # and the OS camera handoff have separate checks.
        self.driver.set_window_size(600, 900)
        self.until("document.documentElement.classList.contains('compact')")
        self.until("document.querySelector('#canvas-actions #next-step')")
        self.until("document.querySelector('#canvas-actions #toggle-fissures')")
        self.click('#phone-overlays')
        self.click('#toggle-fissures')
        self.click('#phone-status')
        self.until("document.querySelector('#canvas-actions #toggle-fissures').getClientRects().length > 0")
        self.click('#tool-inspect')
        self.click('#tool-pointer')
        self.until("document.querySelector('#tool-pointer').getAttribute('aria-pressed') === 'true'")
        self.js("""
            const canvas = document.querySelector('#main-canvas');
            const r = canvas.getBoundingClientRect();
            const y = r.top + r.height / 2 + Math.min(148, Math.max(80, Math.round(r.height * .46)));
            window.aim = {clientX:r.left + r.width / 2, clientY:y, bubbles:true};
            canvas.dispatchEvent(new MouseEvent('mousedown', window.aim));
        """)
        self.until("!document.querySelector('#touch-pointer').hidden")
        self.js("window.dispatchEvent(new MouseEvent('mouseup', window.aim))")
        self.until("document.querySelector('#touch-pointer').hidden")
        self.until("document.querySelector('#last-event').textContent.includes('#')")
        self.click('#tool-pointer')
        self.until("document.querySelector('#tool-pointer').getAttribute('aria-pressed') === 'false'")
        self.click('#touch-done')
        self.click('#phone-nav [data-page="workflow"]')
        self.until("document.querySelector('#btn-take-photo').offsetHeight >= 60")
        # No platform camera or permission dialog on hosted runners.
        self.js("Object.defineProperty(navigator, 'mediaDevices', {configurable:true, value:undefined})")
        self.click('#btn-take-photo')
        self.until("document.querySelector('#camera-native').offsetHeight >= 44")
        self.until("document.querySelector('#camera-input').getAttribute('capture') === 'environment'")
        with zipfile.ZipFile(FIXTURE) as source:
            self.load('camera.png', source.read('image.png'), 'camera-input')
        self.js("delete navigator.mediaDevices")
        self.until("!document.querySelector('#camera-dialog')")
        self.until("document.querySelector('#btn-rect-draw-line:enabled')")
        self.until("document.documentElement.dataset.page === 'image'")
        self.until("document.querySelector('#btn-run-analysis').disabled")
        self.driver.set_window_size(1366, 880)
        self.until("!document.documentElement.classList.contains('compact')")
        self.until("document.querySelector('#btn-take-photo').offsetHeight === 0")
        self.until("document.querySelector('#right-panel #next-step')")
        self.until("document.querySelector('#right-panel #toggle-fissures')")
        print("Compact canvas, pointer, overlays, camera input and desktop restoration passed", flush=True)

    def run(self, url):
        self.driver.set_window_size(1366, 880)
        self.driver.get(url)
        # Surface errors from the page as well as WebDriver on hosted runners.
        self.js("""
            const log = console.error.bind(console);
            window.pageErrors = [];
            console.error = (...args) => {
                pageErrors.push(args.map(String).join(' '));
                log(...args);
            };
            window.addEventListener('error', event => pageErrors.push(event.message));
        """)
        self.click('#welcome-agree')
        self.until("document.querySelector('#opencv-status-dot.dot-ok')")
        self.click('#tool-cite')
        self.until("document.querySelectorAll('.citations section').length === 4")
        assert self.js("return Array.from(document.querySelectorAll('.citation-exports button'), b => b.textContent)") == [
            'BibTeX', 'EndNote', 'RIS']
        self.click('.document .close')
        for tool in ('help', 'methods'):
            self.click('#tool-' + tool)
            self.click('.reader details summary')
            self.until("document.querySelector('.reader details[open]')")
            if tool == 'help':
                assert self.js("return document.querySelectorAll('.reader figcaption em').length") >= 11
            else:
                self.until("document.querySelectorAll('.reader .equation math').length === 60")
            self.click('.document .close')
        self.sessions()
        before = self.js("return document.querySelector('#stats-content').textContent")
        for kind in ['rectification', 'analysis', 'pattern', 'combined']:
            self.demo(kind)
            assert self.js("return document.querySelector('#stats-content').textContent") == before
        self.compact()


def main(name):
    dist = ROOT / 'dist'
    assert (dist / 'index.html').is_file(), 'Run npm run build first'
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(dist))
    with http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, launch(name) as browser:
        version = browser.capabilities['browserVersion']
        print(name, version, flush=True)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        checks = Checks(browser)
        try:
            checks.run(f'http://127.0.0.1:{server.server_port}/')
        except Exception as error:
            status = browser.execute_script("""
                const canvas = document.querySelector('#main-canvas');
                return [canvas?.width + 'x' + canvas?.height, ...(window.pageErrors || []).slice(-2),
                        ...['#last-event', '.demo-coach p', '#opencv-status-text', '.toast:last-child']
                    .map(sel => document.querySelector(sel)?.textContent)].filter(Boolean).join(' / ')
            """)
            print(f'::error::{name} {version} failed at {checks.step} ({type(error).__name__}) {status[:350]}',
                  flush=True)
            print(browser.execute_script("return document.body.innerText.slice(-800)"), flush=True)
            raise
        finally:
            server.shutdown()
        if os.getenv('GITHUB_OUTPUT'):
            with open(os.environ['GITHUB_OUTPUT'], 'a') as output:
                print(f'version={version}', file=output)


if __name__ == '__main__':
    try:
        main(sys.argv[1])
    except Exception as error:
        detail = str(error).strip().splitlines()
        print(f'::error::{type(error).__name__} {detail[0][:400] if detail else ""}', flush=True)
        raise
