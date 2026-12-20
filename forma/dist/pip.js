// The last five seconds of rest.mp4 show “Rest complete”.
const endCard = 5;
const mode = 'picture-in-picture';
const video = document.createElement('video');
video.className = 'rest-video';
video.playsInline = true;
video.muted = true;
video.preload = 'auto';
video.setAttribute('aria-hidden', 'true');

const standard =
  document.pictureInPictureEnabled &&
  typeof video.requestPictureInPicture === 'function';
const webkit = typeof video.webkitSetPresentationMode === 'function';
const floating = () =>
  document.pictureInPictureElement === video ||
  video.webkitPresentationMode === mode;
let loading = false;
let deadline = 0;
let opening;

export async function prepareFloatingRest() {
  if ((!standard && !webkit) || loading || video.src) return;
  loading = true;
  try {
    // Preload once per page, including offline, so the set tap can seek
    // and request presentation without waiting on the network.
    const response = await fetch('./assets/rest.mp4');
    if (!response.ok) throw Error();
    const clip = await response.blob();
    video.src = URL.createObjectURL(clip.slice(0, clip.size, 'video/mp4'));
    document.body.append(video);
    video.load();
  } catch {
    // Missing media must never prevent logging a set or using the inline timer.
    stop();
  } finally {
    loading = false;
  }
}

function stop() {
  deadline = 0;
  clearTimeout(opening);
  opening = null;
  video.pause();
  try {
    if (document.pictureInPictureElement === video)
      document.exitPictureInPicture().catch(() => {});
    else if (video.webkitPresentationMode === mode)
      video.webkitSetPresentationMode('inline');
  } catch {
    // The OS may already have dismissed the window.
  }
}

function align() {
  if (
    !deadline ||
    video.readyState < 1 ||
    video.seeking ||
    !Number.isFinite(video.duration)
  )
    return;
  const position = video.duration - endCard - (deadline - Date.now()) / 1000;
  if (position < 0 || position >= video.duration) return stop();
  if (Math.abs(video.currentTime - position) > 0.6) {
    try {
      video.currentTime = position;
    } catch {
      stop();
    }
  }
}

function present() {
  if (!deadline || opening || !video.videoWidth || video.readyState < 1) return;
  if (deadline <= Date.now()) return stop();
  try {
    align();
    if (!deadline) return;
    if (floating()) {
      if (video.paused) video.play().catch(() => {});
      return;
    }
    // iOS Home Screen apps can advertise PiP while disabling it for the
    // video itself. In that case leave the normal rest timer alone.
    if (
      video.webkitSupportsPresentationMode &&
      !video.webkitSupportsPresentationMode(mode)
    )
      return stop();
    // Some WebKit versions silently ignore presentation requests.
    const request = setTimeout(() => {
      if (!floating()) stop();
    }, 2500);
    opening = request;
    video.play().catch(() => {});
    const result = webkit
      ? video.webkitSetPresentationMode(mode)
      : video.requestPictureInPicture();
    Promise.resolve(result).catch(() => {
      if (opening === request) stop();
    });
  } catch {
    stop();
  }
}

export function startFloatingRest(end) {
  if ((!standard && !webkit) || video.error) return;
  deadline = end;
  prepareFloatingRest();
  present();
}

// Changes to a saved workout may adjust or cancel a running timer, but
// never reopen one the user dismissed or start PiP in a second tab.
export function syncFloatingRest(end) {
  if (!deadline) return;
  if (!end || end <= Date.now()) return stop();
  deadline = end;
  align();
}

function presentationChanged() {
  if (!floating() || !deadline) return stop();
  clearTimeout(opening);
  opening = null;
}

video.addEventListener('loadedmetadata', present);
video.addEventListener('loadeddata', present);
video.addEventListener('seeked', align);
video.addEventListener('enterpictureinpicture', presentationChanged);
video.addEventListener('leavepictureinpicture', presentationChanged);
video.addEventListener('webkitpresentationmodechanged', presentationChanged);
video.addEventListener('ended', stop);
video.addEventListener('error', stop);
