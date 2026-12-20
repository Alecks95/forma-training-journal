import {
  alignTimer,
  enterFloat,
  isFloating,
  stopFloat,
  supportsFloat,
} from './pip.js';
import { clockText } from './ui.js';

// Only an absolute end time crosses from the installed app to Safari.
const video = document.querySelector('video');
const button = document.querySelector('button');
const status = document.querySelector('[role=status]');
const clock = document.querySelector('output');
const deadline = Number(location.hash.slice(1));
const remaining = () => Math.ceil((deadline - Date.now()) / 1000);
let interval, openTimeout, loadTimeout;

function finish(message) {
  clearInterval(interval);
  clearTimeout(openTimeout);
  clearTimeout(loadTimeout);
  stopFloat(video);
  document.querySelector('.player').hidden = true;
  button.hidden = true;
  document.querySelector('h1').textContent = message;
  status.textContent = 'Return to Form to continue your workout.';
}

function nativeControls() {
  if (isFloating(video) || remaining() <= 0) return;
  video.controls = true;
  status.textContent =
    'Tap the video and use its Picture in Picture control, or try Float timer again.';
}

function updateMode() {
  clearTimeout(openTimeout);
  const active = isFloating(video);
  if (!active && !video.ended && remaining() > 0 && video.paused)
    video.play().catch(() => {
      video.controls = true;
    });
  button.textContent = active ? 'Return timer to Safari' : 'Float timer';
  status.textContent = active
    ? 'You can go to your Home Screen now.'
    : 'Tap Float timer, then go Home.';
}

function tick() {
  const seconds = remaining();
  if (seconds <= 0) return finish('Rest complete');
  const text = clockText(seconds);
  if (clock.textContent !== text) clock.textContent = text;
  alignTimer(video, deadline);
}

function showVideo() {
  if (
    video.paused ||
    video.readyState < 2 ||
    video.seeking ||
    !video.videoWidth ||
    remaining() <= 0
  )
    return;
  alignTimer(video, deadline);
  if (video.seeking) return;
  clearTimeout(loadTimeout);
  clock.hidden = true;
  if (button.disabled || button.dataset.retry) {
    delete button.dataset.retry;
    button.disabled = false;
    updateMode();
  }
}

function offerPlayback() {
  if (remaining() <= 0 || !button.disabled || video.error) return;
  button.dataset.retry = 'true';
  button.disabled = false;
  button.textContent = 'Play timer';
  status.textContent = 'Start the video to enable Picture in Picture.';
}

button.onclick = async () => {
  if (button.dataset.retry) {
    // Low Power Mode can require a direct tap to load and start media.
    try {
      await video.play();
      showVideo();
    } catch {
      video.controls = true;
      clock.hidden = true;
      status.textContent = 'Press play on the video, then tap Float timer.';
    }
    return;
  }
  if (isFloating(video)) {
    stopFloat(video);
    return;
  }
  tick();
  if (remaining() <= 0) return;
  if (!supportsFloat(video)) return nativeControls();
  try {
    // The WebKit presentation method can return without entering PiP.
    openTimeout = setTimeout(nativeControls, 2200);
    await enterFloat(video);
    if (isFloating(video)) updateMode();
  } catch {
    nativeControls();
  }
};

function start() {
  if (!Number.isSafeInteger(deadline) || deadline <= 0 || remaining() > 4499)
    return finish('Open a new timer in Form');
  if (remaining() <= 0) return finish('Rest complete');
  interval = setInterval(tick, 250);
  tick();
  video.addEventListener('loadedmetadata', tick);
  video.addEventListener('loadeddata', showVideo);
  video.addEventListener('seeked', showVideo);
  video.addEventListener('playing', showVideo);
  for (const event of [
    'enterpictureinpicture',
    'leavepictureinpicture',
    'webkitpresentationmodechanged',
  ])
    video.addEventListener(event, updateMode);
  video.addEventListener('ended', () => finish('Rest complete'));
  video.addEventListener('error', () => {
    clock.hidden = false;
    button.hidden = true;
    status.textContent =
      'The video could not load. The countdown will continue here.';
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) tick();
  });
  // Bypass older Form workers that answer Safari's range requests with
  // a complete cached file, preventing the initial seek.
  video.src = './assets/rest.mp4?timer=25';
  loadTimeout = setTimeout(offerPlayback, 3500);
  video.play().catch(offerPlayback);
}

window.addEventListener('hashchange', () => location.reload());
start();
