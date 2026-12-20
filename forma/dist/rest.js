import { btn, clockText, esc, icon } from './ui.js';
import { prepareFloatingRest, syncFloatingRest } from './pip.js';

let preparedFor;
let previous;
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
  return btn(
    'rest-edit',
    icon('timer', 16) +
      (running
        ? '<span role="timer" id="timer-count">' +
          clockText(secondsLeft(active)) +
          '</span>'
        : '<span>' + duration + '</span>'),
    'rest-control' + (running ? ' running' : ''),
    entry + ' data-duration="' + duration + '" aria-label="' + label + '"',
  );
}

export function resumeRest(active) {
  const seconds = secondsLeft(active);
  return seconds
    ? '<strong class="resume-rest" role="timer">Rest ' +
        clockText(seconds) +
        '</strong>'
    : '';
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

export function tickRest(active, toast) {
  if (active && preparedFor !== active.id) {
    preparedFor = active.id;
    prepareFloatingRest();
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
    }
    document.querySelector('.resume-rest')?.remove();
    const editor = document.querySelector('.live-rest');
    if (editor) editor.hidden = true;
    syncFloatingRest(0);
    return;
  }
  if (!previous || previous.restUntil !== active.restUntil)
    previous = { id: active.id, restUntil: active.restUntil };
  syncFloatingRest(active.restUntil);
  const time = clockText(remaining);
  for (const el of document.querySelectorAll('#timer-count, .live-rest strong'))
    if (el.textContent !== time) el.textContent = time;
  const resume = document.querySelector('.resume-rest');
  if (resume && resume.textContent !== 'Rest ' + time)
    resume.textContent = 'Rest ' + time;
}
