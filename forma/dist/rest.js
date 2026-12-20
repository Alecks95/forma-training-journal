import { btn, clockText, esc, icon } from './ui.js';

// A real, silent one-frame-per-second video keeps counting in iOS Picture in
// Picture even while the journal's JavaScript is suspended on the Home Screen.
// The final five seconds of the clip read “Rest complete”.
const completeFrames = 5;
const video = document.createElement('video');
video.className = 'rest-video';
video.playsInline = true;
video.muted = true;
video.preload = 'auto';
video.setAttribute('aria-hidden', 'true');
const mode = 'picture-in-picture';
const standard =
  document.pictureInPictureEnabled &&
  typeof video.requestPictureInPicture === 'function';
const available =
  standard || typeof video.webkitSetPresentationMode === 'function';
let loading = false;
let preparedFor;
let previous;
let deadline = 0;
const floating = () =>
  document.pictureInPictureElement === video ||
  video.webkitPresentationMode === mode;
const secondsLeft = (active) =>
  Math.max(0, Math.ceil((active.restUntil - Date.now()) / 1000));
function restingHere(active, item) {
  return (
    secondsLeft(active) > 0 &&
    item.sets.some((set) => set.entryId === active.restSetId)
  );
}

export function restControls(active, item, entry) {
  const running = restingHere(active, item);
  const duration = clockText(item.rest);
  const label = 'Edit rest for ' + esc(item.name);
  return (
    btn(
      'rest-edit',
      icon('timer', 16) +
        (running
          ? '<span role="timer" id="timer-count">' +
            clockText(secondsLeft(active)) +
            '</span>'
          : '<span>' + duration + '</span>'),
      'rest-control' + (running ? ' running' : ''),
      entry + ' data-duration="' + duration + '" aria-label="' + label + '"',
    ) +
    (running && available
      ? btn(
          'rest-float',
          icon('pip', 22),
          'icon-button rest-float',
          'aria-label="Float rest timer on Home Screen" title="Picture in Picture" aria-pressed="' +
            floating() +
            '"',
        )
      : '')
  );
}

export function restEditor(active, item) {
  if (!restingHere(active, item)) return '';
  const data = 'data-rest-set="' + active.restSetId + '"';
  return (
    '<div class="live-rest"><strong role="timer">' +
    clockText(secondsLeft(active)) +
    '</strong>' +
    btn('rest-add', '+15s', 'button', data) +
    btn('rest-skip', 'Skip', 'button', data) +
    '</div>'
  );
}

async function prepareVideo() {
  if (!available || loading || video.src) return;
  loading = true;
  try {
    // Serve a local blob so Safari can seek immediately, including offline.
    const response = await fetch('./assets/rest.mp4');
    if (!response.ok) throw Error();
    const clip = await response.blob();
    video.src = URL.createObjectURL(clip.slice(0, clip.size, 'video/mp4'));
    document.body.append(video);
    video.load();
  } catch {
    // A later tap can retry without interrupting the in-app timer.
  } finally {
    loading = false;
  }
}

function stopVideo() {
  deadline = 0;
  video.pause();
  if (document.pictureInPictureElement === video) {
    document.exitPictureInPicture().catch(() => {});
  } else if (video.webkitPresentationMode === mode) {
    video.webkitSetPresentationMode('inline');
  }
}
function updateFloatingState() {
  const open = floating();
  document
    .querySelector('.rest-float')
    ?.setAttribute('aria-pressed', String(open));
  if (!open) {
    deadline = 0;
    video.pause();
  }
}
video.addEventListener('enterpictureinpicture', updateFloatingState);
video.addEventListener('leavepictureinpicture', updateFloatingState);
video.addEventListener('webkitpresentationmodechanged', updateFloatingState);
video.addEventListener('ended', stopVideo);

function syncVideo() {
  if (!deadline || video.readyState < 1 || video.seeking) return;
  const position =
    video.duration - completeFrames - (deadline - Date.now()) / 1000;
  if (
    position >= 0 &&
    position < video.duration &&
    Math.abs(video.currentTime - position) > 0.6
  )
    video.currentTime = position;
}
video.addEventListener('seeked', syncVideo);

export async function toggleFloatingTimer(active, toast) {
  if (floating()) return stopVideo();
  if (!active || !secondsLeft(active)) return;
  if (video.error) {
    toast('This device could not play the timer. Rest continues in Form.');
    return;
  }
  if (video.readyState < 1) {
    prepareVideo();
    toast('Loading the timer. Tap again in a moment.');
    return;
  }
  if (secondsLeft(active) > video.duration - completeFrames) {
    toast('Picture in Picture is available below 75 minutes.');
    return;
  }
  try {
    deadline = active.restUntil;
    syncVideo();
    // Both calls must start within the tap's user activation on iOS.
    const play = video.play();
    const open = standard
      ? video.requestPictureInPicture()
      : video.webkitSetPresentationMode(mode);
    await Promise.all([play, open]);
    if (!deadline) stopVideo();
  } catch {
    stopVideo();
    toast('Picture in Picture is unavailable. Rest continues in Form.');
  }
}

export function tickRest(active, toast) {
  if (active && preparedFor !== active.id) {
    preparedFor = active.id;
    prepareVideo();
  }
  const remaining = active ? secondsLeft(active) : 0;
  if (!remaining) {
    if (!previous) return;
    if (active?.id === previous.id && active.restUntil === previous.restUntil)
      toast('Rest complete');
    previous = null;
    const time = document.getElementById('timer-count');
    if (time) {
      const control = time.closest('.rest-control');
      control.classList.remove('running');
      time.textContent = control.dataset.duration;
      time.removeAttribute('id');
      time.removeAttribute('role');
      control.parentElement.querySelector('.rest-float')?.remove();
    }
    const editor = document.querySelector('.live-rest');
    if (editor) editor.hidden = true;
    if (deadline) stopVideo();
    return;
  }
  if (!previous || previous.restUntil !== active.restUntil) {
    prepareVideo();
    previous = { id: active.id, restUntil: active.restUntil };
    if (deadline) deadline = active.restUntil;
  }
  if (deadline) syncVideo();
  const time = clockText(remaining);
  for (const el of document.querySelectorAll('#timer-count, .live-rest strong'))
    if (el.textContent !== time) el.textContent = time;
}
