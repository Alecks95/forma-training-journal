import { btn, clockText, esc, icon } from './ui.js';

import {
  alignTimer,
  enterFloat,
  isFloating,
  stopFloat,
  supportsFloat,
} from './pip.js';

// Some iOS Home Screen apps advertise PiP globally but reject it for every
// video. Safari can play the same countdown in its own browsing context.
const installedOnIOS =
  navigator.standalone === true ||
  (matchMedia('(display-mode: standalone)').matches &&
    (/iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)));
const video = document.createElement('video');
video.className = 'rest-video';
video.playsInline = true;
video.muted = true;
video.preload = 'auto';
video.setAttribute('aria-hidden', 'true');
const available =
  installedOnIOS ||
  (document.pictureInPictureEnabled &&
    typeof video.requestPictureInPicture === 'function') ||
  typeof video.webkitSetPresentationMode === 'function';
let loading = false;
let preparedFor;
let previous;
let deadline = 0;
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
            isFloating(video) +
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
  if (!available || installedOnIOS || loading || video.src) return;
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
  stopFloat(video);
}

function safariTimer(endTime, sheet) {
  const url = new URL('./timer.html', location.href);
  url.hash = String(endTime);
  const safariUrl = url.href.replace(/^https:/, 'x-safari-https:');
  const dialog = sheet(
    'Home Screen timer',
    '<p>Open the countdown in Safari, then tap <strong>Float timer</strong>. If you change the rest time in Form, open the timer again.</p>' +
      '<a class="primary full space-top" href="' +
      esc(safariUrl) +
      '" data-open-timer>Open in Safari</a>' +
      '<button type="button" class="button full space-top" data-copy-timer>Copy timer link</button>' +
      '<p class="space-top" data-timer-help role="status">If Safari stays closed, copy the link and paste it into Safari.</p>',
  );
  dialog.dataset.timerDeadline = String(endTime);
  const help = dialog.querySelector('[data-timer-help]');
  dialog.querySelector('[data-copy-timer]').onclick = async () => {
    try {
      await navigator.clipboard.writeText(url.href);
      help.textContent = 'Copied. Paste the timer link into Safari.';
    } catch {
      const field = document.createElement('input');
      field.readOnly = true;
      field.value = url.href;
      field.setAttribute('aria-label', 'Timer link');
      field.className = 'full';
      help.replaceChildren('Copy this link and paste it into Safari.', field);
      field.select();
    }
  };
  const onLeave = () => {
    if (document.hidden) dialog.close();
  };
  document.addEventListener('visibilitychange', onLeave);
  dialog.addEventListener(
    'close',
    () => document.removeEventListener('visibilitychange', onLeave),
    { once: true },
  );
}
function updateFloatingState() {
  const open = isFloating(video);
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
  alignTimer(video, deadline || previous?.restUntil);
}
video.addEventListener('loadedmetadata', syncVideo);
video.addEventListener('seeked', syncVideo);

export async function toggleFloatingTimer(active, toast, sheet) {
  if (isFloating(video)) return stopVideo();
  if (!active || !secondsLeft(active)) return;
  if (installedOnIOS) return safariTimer(active.restUntil, sheet);
  if (video.error) {
    toast('This device could not play the timer. Rest continues in Form.');
    return;
  }
  if (video.readyState < 1) {
    prepareVideo();
    toast('Loading the timer. Tap again in a moment.');
    return;
  }
  if (secondsLeft(active) > video.duration - 5) {
    toast('Picture in Picture is available below 75 minutes.');
    return;
  }
  try {
    deadline = active.restUntil;
    syncVideo();
    if (!supportsFloat(video) || !video.videoWidth) throw Error();
    await enterFloat(video);
    if (!deadline) stopVideo();
  } catch {
    stopVideo();
    if (active.restUntil > Date.now()) safariTimer(active.restUntil, sheet);
  }
}

export function tickRest(active, toast) {
  const handoff = document.querySelector('dialog[open][data-timer-deadline]');
  if (
    handoff &&
    (Number(handoff.dataset.timerDeadline) !== active?.restUntil ||
      !secondsLeft(active))
  )
    handoff.close();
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
    syncVideo();
  }
  if (deadline) syncVideo();
  const time = clockText(remaining);
  for (const el of document.querySelectorAll('#timer-count, .live-rest strong'))
    if (el.textContent !== time) el.textContent = time;
}
