"""Exercise the phone camera with Chromium's simulated hardware.

Usage: python tools/check_camera.py http://localhost:4173/
A secure context (HTTPS or localhost) is required for the live camera.
"""
from pathlib import Path
import shutil
import sys
import tempfile

from playwright.sync_api import sync_playwright


def check_camera(browser, url):
    page = browser.new_page(viewport={"width": 390, "height": 844},
                            is_mobile=True, has_touch=True, locale="en-US")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(20000)
    page.context.grant_permissions(["camera"])
    page.goto(url)
    page.tap("#welcome-agree")
    page.wait_for_selector("#phone-status .dot-ok")
    assert page.evaluate("window.isSecureContext && !!navigator.mediaDevices")
    fixture = Path(__file__).resolve().parents[1] / "tests/v53/geometry.bark"
    page.set_input_files("#file-input-session", fixture)
    page.wait_for_selector("#tool-inspect:enabled")
    page.tap('#phone-nav [data-page="workflow"]')
    original = page.text_content("#stats-content")

    def live(button="#btn-take-photo"):
        page.tap(button)
        page.wait_for_selector("#camera-shutter")
        tracks = page.evaluate("""() => {
            window.tracks = document.querySelector('#camera-preview').srcObject.getTracks();
            return tracks.map(t => [t.kind, t.readyState]);
        }""")
        assert tracks == [["video", "live"]]
        return page.locator("#camera-preview").evaluate("el => [el.videoWidth, el.videoHeight]")

    def stopped():
        assert page.evaluate("tracks.every(track => track.readyState === 'ended')")

    def same_session():
        assert page.is_enabled("#tool-inspect")
        assert page.text_content("#stats-content") == original

    def close():
        page.tap("#camera-dialog .cancel")
        page.wait_for_selector("#camera-dialog", state="detached")
        same_session()

    def shoot():
        page.tap("#camera-shutter")
        page.wait_for_selector("#camera-use")
        stopped()
        same_session()
        return page.locator("#camera-still").evaluate("el => [el.naturalWidth, el.naturalHeight]")

    # Closing a live preview must release the device, as must leaving the page.
    live()
    close()
    stopped()
    live()
    page.evaluate("window.dispatchEvent(new Event('pagehide'))")
    page.wait_for_selector("#camera-dialog", state="detached")
    stopped()
    same_session()
    live()
    # Give the native camera exclusive access when switching away from a
    # live stream. Cancelling its file dialog must leave the session intact.
    with page.expect_file_chooser() as picker:
        page.tap("#camera-native")
    stopped()
    picker.value.set_files([])
    close()

    # Losing a camera or returning from the background shows a retry action.
    live()
    page.evaluate("""() => {
        Object.defineProperty(document, 'hidden', {configurable:true, value:true});
        document.dispatchEvent(new Event('visibilitychange'));
        delete document.hidden;
    }""")
    stopped()
    assert page.is_visible("#camera-retry")
    close()

    # Even a permission request resolved after cancellation must not reopen
    # a camera or replace the photo. Use a real simulated stream for the race.
    page.evaluate("""() => {
        const media = navigator.mediaDevices;
        const open = media.getUserMedia.bind(media);
        media.getUserMedia = async constraints => {
            window.requested = constraints;
            const stream = await open(constraints);
            window.lateTrack = stream.getVideoTracks()[0];
            await new Promise(resolve => { window.release = resolve; });
            return stream;
        };
    }""")
    page.tap("#btn-take-photo")
    page.wait_for_function("!!window.release")
    assert page.evaluate("requested.video.facingMode.ideal === 'environment' && requested.audio === false")
    close()
    page.evaluate("release()")
    page.wait_for_function("lateTrack.readyState === 'ended'")
    page.evaluate("delete navigator.mediaDevices.getUserMedia")
    same_session()
    print("Camera cancellation, native handoff, background, page exit and late permission response passed")

    # Exercise denial, retry, a full photo, and the video-frame path used
    # on devices without the still API. Only Use photo may replace the data.
    page.context.clear_permissions()
    page.context.grant_permissions([], origin=url)
    page.tap("#btn-take-photo")
    page.wait_for_selector("#camera-retry")
    assert "blocked" in page.inner_text("#camera-status")
    assert page.is_visible("#camera-native")
    same_session()
    page.context.grant_permissions(["camera"], origin=url)
    live("#camera-retry")
    first = shoot()
    assert min(first) > 0
    size = live("#camera-retry")
    page.set_viewport_size({"width": 844, "height": 390})
    page.evaluate("window.ImageCapture = undefined")
    assert shoot() == size
    page.tap("#camera-use")
    page.wait_for_selector("#main-canvas")
    assert page.is_disabled("#tool-inspect") and page.is_disabled("#btn-run-analysis")
    assert page.is_enabled("#btn-rect-draw-line")
    assert page.is_hidden("#camera-dialog")
    assert not errors, errors
    page.close()
    print("Denied permission, retry, review, retake and uncalibrated photo passed", first, size)


def portrait_camera(browser, url, phone):
    """Keep both ends of a portrait frame through preview and capture."""
    page = browser.new_page(**phone, locale="en-US")
    page.set_default_timeout(30000)
    page.context.grant_permissions(["camera"])
    page.goto(url)
    page.tap("#welcome-agree")
    page.wait_for_selector("#phone-status .dot-ok")
    page.tap("#btn-take-photo")
    page.wait_for_selector("#camera-shutter")
    video = page.locator("#camera-preview").evaluate("el => [el.videoWidth, el.videoHeight]")
    assert video == [3060, 4080], video
    page.tap("#camera-shutter")
    page.wait_for_selector("#camera-use")
    still = page.locator("#camera-still").evaluate("el => [el.naturalWidth, el.naturalHeight]")
    assert still == video, still
    page.tap("#camera-use")
    page.wait_for_selector("#main-canvas")
    assert page.is_enabled("#btn-rect-draw-line") and page.is_disabled("#btn-run-analysis")
    page.close()
    print("Full portrait reference photo passed", still)


if __name__ == "__main__":
    with sync_playwright() as pw:
        flags = ["--use-fake-device-for-media-stream", "--deny-permission-prompts"]
        with pw.chromium.launch(executable_path=shutil.which("chromium"), args=flags) as browser:
            check_camera(browser, sys.argv[1])
        # A single JPEG can serve as a repeating MJPEG camera frame.
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "reference.mjpeg"
            sample = Path(__file__).resolve().parents[1] / "test_images/Quercus_cerris_DBH_47_rectification.jpg"
            shutil.copyfile(sample, source)
            flags.append("--use-file-for-fake-video-capture=" + str(source))
            with pw.chromium.launch(executable_path=shutil.which("chromium"), args=flags) as browser:
                portrait_camera(browser, sys.argv[1], pw.devices["Pixel 7"])
