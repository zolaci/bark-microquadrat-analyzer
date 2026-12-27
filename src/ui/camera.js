import { t } from '../i18n/index.js';
import { checkDimensions } from '../algorithms/limits.js';
import { encodeCanvasPng } from '../image/imageUtils.js';
import { showModal } from './modals.js';

const stop = (stream) => stream?.getTracks().forEach((track) => track.stop());

export function cameraError(error) {
  return ['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(error?.name)
    ? 'camera.denied'
    : 'camera.failed';
}

async function capture(video, track) {
  // Android Chrome can expose a higher resolution still than the video stream.
  // Some devices expose ImageCapture but reject takePhoto or never settle it.
  if (typeof ImageCapture === 'function') {
    let timer;
    try {
      const photo = await Promise.race([
        new ImageCapture(track).takePhoto(),
        new Promise((resolve) => {
          timer = setTimeout(resolve, 6000);
        }),
      ]);
      if (photo?.size) return photo;
    } catch {
      // Use the full video frame on a camera without a working still API.
    } finally {
      clearTimeout(timer);
    }
  }
  if (track.readyState !== 'live' || video.readyState < 2) throw Error('Camera stopped');
  checkDimensions(video.videoWidth, video.videoHeight);
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0);
  return encodeCanvasPng(canvas);
}

export function takePhoto() {
  return showModal((overlay) => new Promise((resolve) => mountCamera(overlay, resolve)));
}

// A phone may deny camera access, leave a permission request pending, or
// deliver a stream after the user has left. Only the current request owns
// the preview. Neither cancellation nor retaking touches the current image.
function mountCamera(overlay, resolve) {
  overlay.append(document.getElementById('camera-template').content.cloneNode(true));
  for (const el of overlay.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  const get = (selector) => overlay.querySelector(selector);
  const view = get('.camera-view');
  const video = get('video');
  const still = get('img');
  const close = get('.cancel');
  const retry = get('#camera-retry');
  const shutter = get('#camera-shutter');
  const use = get('#camera-use');
  const native = get('#camera-native');
  const picker = get('#camera-input');
  let generation = 0,
    timer,
    file,
    url,
    stream;

  function reset() {
    generation++;
    clearTimeout(timer);
    stop(stream);
    stream = null;
    video.srcObject = null;
    if (url) URL.revokeObjectURL(url);
    url = file = null;
    still.removeAttribute('src');
  }

  function display(phase, message) {
    get('#camera-status').textContent = t(message);
    const review = phase === 'review';
    view.hidden = !['connecting', 'live', 'saving', 'review'].includes(phase);
    still.hidden = !review;
    video.hidden = review;
    shutter.hidden = phase !== 'live';
    retry.hidden = !(review || phase === 'error');
    retry.textContent = t(review ? 'camera.retake' : 'camera.retry');
    use.hidden = !review;
    native.hidden = review || phase === 'saving';
  }

  function fail(key) {
    reset();
    display('error', key);
  }

  function finish(result) {
    reset();
    document.removeEventListener('visibilitychange', pause);
    window.removeEventListener('pagehide', leave);
    resolve(result);
  }

  function pause() {
    if (document.hidden && stream) fail('camera.interrupted');
  }

  function leave() {
    finish(null);
  }

  async function start() {
    reset();
    const request = generation;
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        display('unavailable', 'camera.unavailable');
        return;
      }
      display('waiting', 'camera.start');
      timer = setTimeout(() => fail('camera.failed'), 30000);
      const next = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          // Prefer the full sensor frame. Fixed landscape constraints can
          // otherwise crop a portrait photo and remove a reference scale.
          resizeMode: { ideal: 'none' },
          width: { ideal: 4032 },
          height: { ideal: 4032 },
        },
      });
      if (request !== generation || document.hidden) {
        stop(next);
        if (request === generation) fail('camera.interrupted');
        return;
      }
      stream = next;
      const track = stream.getVideoTracks()[0];
      display('connecting', 'camera.start');
      track.onended = () => {
        if (request === generation) fail('camera.interrupted');
      };
      video.muted = true;
      video.srcObject = stream;
      await video.play();
      if (request !== generation) return;
      clearTimeout(timer);
      display('live', 'phone.photoHint');
    } catch (error) {
      if (request === generation) fail(cameraError(error));
    }
  }

  shutter.onclick = async () => {
    if (!stream || shutter.hidden) return;
    const request = generation;
    display('saving', 'camera.saving');
    try {
      const blob = await capture(video, stream.getVideoTracks()[0]);
      if (request !== generation) return;
      stop(stream);
      stream = video.srcObject = null;
      url = URL.createObjectURL(blob);
      still.src = url;
      await still.decode();
      if (request !== generation) return;
      try {
        checkDimensions(still.naturalWidth, still.naturalHeight);
      } catch {
        fail('camera.large');
        return;
      }
      const ext = blob.type === 'image/png' ? 'png' : 'jpg';
      file = new File([blob], 'bark-' + Date.now() + '.' + ext, { type: blob.type });
      display('review', 'camera.review');
      use.focus({ preventScroll: true });
    } catch {
      if (request === generation) fail('camera.captureFailed');
    }
  };

  // The fallback is a real file control directly under the finger. Release
  // the browser stream before the operating system tries to open its camera.
  picker.onclick = () => {
    reset();
    display('error', 'camera.pickerHelp');
  };
  picker.onchange = () => {
    if (picker.files?.length) finish(picker.files[0]);
  };
  close.setAttribute('aria-label', t('modal.cancel'));
  close.onclick = leave;
  retry.onclick = start;
  use.onclick = () => {
    if (file) finish(file);
  };
  window.addEventListener('pagehide', leave);
  document.addEventListener('visibilitychange', pause);
  close.focus({ preventScroll: true });
  start();
}
