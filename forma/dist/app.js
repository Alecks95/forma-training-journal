import {
  openDatabase,
  gymOf,
  updateJournal,
  localDay,
  shiftDay,
  startSession,
  emptySet,
  doneSets,
  kgWeight,
} from './model.js';
import { icon, btn, esc, smallBtn, field, clockText } from './ui.js';
import { renderView, tabs } from './views.js';
import { buildForms } from './forms.js';
import { tickRest, restEditor } from './rest.js';
import { startFloatingRest, syncFloatingRest } from './pip.js';
import { buildGyms } from './gyms.js';
let state,
  toastTimer,
  lastRoute = '';
const ctx = {
  foodDay: localDay(),
  exercise: '',
  routine: '',
  graphSet: null,
  graphPoint: null,
};
const main = document.querySelector('main'),
  nav = document.querySelector('nav');
const bus =
  'BroadcastChannel' in window
    ? new BroadcastChannel('forma-journal-changes')
    : null;
const route = () => {
  const p = location.hash.slice(1);
  return [...tabs, 'run'].includes(p) ? p : 'workouts';
};
function toast(message) {
  const t = document.querySelector('#toast');
  t.textContent = message;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}
function scrollPageToTop(behavior) {
  const options = { top: 0, behavior };
  main.scrollTo(options);
  window.scrollTo(options);
}
function draw() {
  if (!state) return;
  const p = route();
  if (p === 'run' && !state.active) {
    location.replace('#workouts');
    return;
  }
  if (ctx.gymId !== state.gymId) {
    Object.assign(ctx, {
      gymId: state.gymId,
      exercise: '',
      routine: '',
      graphSet: null,
      graphPoint: null,
      historyDay: null,
      historyMonth: null,
    });
    scrollPageToTop('instant');
  }
  main.dataset.route = p;
  main.innerHTML = renderView(p, state, ctx);
  nav.querySelectorAll('a').forEach((a) => {
    const active = a.hash === '#' + (p === 'run' ? 'workouts' : p);
    a.classList.toggle('active', active);
    if (active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  if (p !== lastRoute) {
    main.classList.remove('page-enter');
    if (lastRoute) {
      void main.offsetWidth;
      main.classList.add('page-enter');
    }
    lastRoute = p;
    scrollPageToTop('instant');
  }
  document.title =
    (p === 'run' ? 'Workout' : p[0].toUpperCase() + p.slice(1)) + ' · Form';
  tick();
}
async function refresh() {
  state = await updateJournal();
  return state;
}
async function save(fn, render = true) {
  const gymId = state.gymId;
  state = await updateJournal((journal) => {
    if (journal.gymId !== gymId)
      throw Error('Your gym changed in another window. Reopen this screen.');
    return fn(journal);
  });
  bus?.postMessage('saved');
  if (render) draw();
  return state;
}
function go(p) {
  if (route() === p) draw();
  else location.hash = p;
}
function closeAll() {
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
}
function sheet(title, html) {
  const d = document.createElement('dialog');
  d.setAttribute('aria-label', title);
  d.innerHTML =
    '<div class="sheet"><div class="sheet-head"><h2>' +
    esc(title) +
    '</h2>' +
    smallBtn('close', 'Close dialog', 'close') +
    '</div>' +
    html +
    '</div>';
  document.querySelector('#dialogs').append(d);
  d.addEventListener('close', () => d.remove(), { once: true });
  d.addEventListener('click', (e) => {
    if (e.target !== d) return;
    const r = d.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      d.close();
  });
  d.showModal();
  return d;
}
function form(title, html, label, submit) {
  const d = sheet(
    title,
    '<form><div class="form-body">' +
      html +
      '<div class="form-error" role="alert"></div></div><div class="form-footer">' +
      btn('close', 'Cancel', 'button') +
      '<button class="primary" type="submit">' +
      esc(label) +
      '</button></div></form>',
  );
  const form = d.querySelector('form');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const button = form.querySelector('[type=submit]');
    if (button.disabled) return;
    button.disabled = true;
    try {
      await submit(new FormData(form), d);
      d.close();
    } catch (e) {
      d.querySelector('.form-error').textContent =
        e.message || 'Could not save. Try again.';
    } finally {
      button.disabled = false;
    }
  };
  return d;
}
const confirm = (title, summary, label, submit) =>
  form(title, '<p>' + esc(summary) + '</p>', label, submit);
const gyms = buildGyms({
  state: () => state,
  save,
  form,
  confirm,
  sheet,
  toast,
  closeAll,
});
const forms = buildForms({
  promptForGym: gyms.promptForGym,
  state: () => state,
  ctx,
  save,
  sheet,
  form,
  confirm,
  toast,
  go,
  draw,
  refresh,
});
function tick() {
  tickRest(state?.active, toast);
  const elapsed = document.querySelector('#elapsed');
  if (elapsed && state?.active)
    elapsed.textContent = clockText(
      Math.max(0, Math.floor((Date.now() - state.active.started) / 1000)),
    );
}
function requireActive(s, id) {
  if (!s.active || s.active.id !== id)
    throw Error('This session has changed. Reopen the workout.');
  return s.active;
}
function activeItem(s, workoutId, entryId) {
  const item = requireActive(s, workoutId).items.find(
    (i) => i.entryId === entryId,
  );
  if (!item) throw Error('This exercise was removed from the workout.');
  return item;
}
function findSet(item, id) {
  const set = item.sets.find((set) => set.entryId === id);
  if (!set) throw Error('This set was removed.');
  return set;
}
async function begin(id) {
  closeAll();
  await save((s) => {
    if (s.active) return;
    const r = gymOf(s).routines.find((x) => x.id === id);
    if (!r) throw Error('Choose an existing routine.');
    if (!r.items.length) throw Error('Add an exercise to this routine first.');
    s.active = startSession(r, s);
  });
  go('run');
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
}
async function completeSet(b) {
  const row = b.closest('.set-line'),
    { workout, entry, setId } = b.dataset,
    u = state.unit,
    done = b.getAttribute('aria-pressed') !== 'true';
  const inputs = [...row.querySelectorAll('input')];
  if (inputs.some((x) => !x.reportValidity())) return;
  const values = Object.fromEntries(
    inputs.map((x) => [x.dataset.set, Number(x.value)]),
  );
  values.kg = kgWeight(values.kg, u);
  const checkedAt = Date.now();
  // The set tap grants user activation. Request the overlay before IndexedDB
  // finishes, then use the saved end time for both countdowns.
  if (done) {
    const { rest } = activeItem(state, workout, entry);
    if (rest) startFloatingRest(checkedAt + rest * 1000);
  }
  try {
    await save((s) => {
      const item = activeItem(s, workout, entry);
      const a = s.active;
      Object.assign(findSet(item, setId), values, { done });
      if (!done && a.restSetId !== setId) return;
      a.restUntil = done && item.rest ? checkedAt + item.rest * 1000 : 0;
      a.restSetId = a.restUntil ? setId : null;
    });
  } finally {
    syncFloatingRest(state.active?.restUntil);
  }
}
function finish() {
  const a = state.active,
    finished = doneSets(a).length,
    total = a.items.reduce((n, i) => n + i.sets.length, 0);
  if (!finished) return;
  const end = async () => {
    await save((s) => {
      const w = requireActive(s, a.id);
      if (!doneSets(w).length) throw Error('Complete a set before finishing.');
      gymOf(s).sessions.push({
        ...w,
        ended: Math.max(w.started, Date.now()),
        restUntil: 0,
        restSetId: null,
      });
      s.active = null;
    }, false);
    go('workouts');
    toast('Workout saved');
  };
  if (finished < total)
    confirm(
      'Finish this workout?',
      'You completed ' +
        finished +
        ' of ' +
        total +
        ' sets. Only completed sets count toward progression.',
      'Finish workout',
      end,
    );
  else return end();
}
function discard() {
  const id = state.active.id;
  confirm(
    'Discard this session?',
    'This removes the in-progress session. Your saved routine stays in your library.',
    'Discard session',
    async () => {
      await save((s) => {
        requireActive(s, id);
        s.active = null;
      }, false);
      go('workouts');
      toast('Session discarded');
    },
  );
}
function editRest(workout, entry) {
  const item = activeItem(state, workout, entry);
  form(
    'Rest timer',
    restEditor(state.active, item) +
      field('Rest after each set (seconds)', 'rest', item.rest, {
        max: 3600,
        step: 1,
      }) +
      '<p>Applies to this exercise in the current session.</p>',
    'Save rest time',
    async (fd) => {
      await save((s) => {
        activeItem(s, workout, entry).rest = Number(fd.get('rest'));
      });
      toast('Rest time saved');
    },
  );
}
async function actions(action, b) {
  const id = b.dataset.id,
    day = b.dataset.day,
    dialog = b.closest('dialog');
  switch (action) {
    case 'inline':
      return;
    case 'close':
      dialog?.close();
      return;
    case 'gyms':
      dialog?.close();
      gyms.picker();
      return;
    case 'gym-switch':
      return gyms.select(id);
    case 'gym-edit':
    case 'gym-new':
      gyms.edit(id);
      return;
    case 'week-day':
      ctx.historyMonth = day.slice(0, 7);
      ctx.historyDay = day;
      go('history');
      return;
    case 'settings':
      forms.settings();
      return;
    case 'history-month':
      ctx.historyMonth = b.dataset.month;
      ctx.historyDay = null;
      draw();
      (
        main.querySelector(
          '[aria-label="' + b.getAttribute('aria-label') + '"]:not(:disabled)',
        ) || main.querySelector('[data-do="history-month"]')
      ).focus({ preventScroll: true });
      return;
    case 'history-day':
      ctx.historyDay = day;
      draw();
      main
        .querySelector('[data-do="history-day"][aria-pressed="true"]')
        .focus({ preventScroll: true });
      return;
    case 'routine-toggle':
      ctx.routine = ctx.routine === id ? '' : id;
      for (const toggle of main.querySelectorAll('.routine-toggle')) {
        const expanded = toggle.dataset.id === ctx.routine;
        toggle.setAttribute('aria-expanded', String(expanded));
        document.getElementById(toggle.getAttribute('aria-controls')).inert =
          !expanded;
      }
      return;
    case 'routine-new':
    case 'routine-edit':
      if (dialog) dialog.close();
      forms.routine(id);
      return;
    case 'session-detail':
      await forms.sessionDetails(id, b.dataset.gym);
      return;
    case 'manage-exercise':
      forms.manageExercise(b.dataset.workout, b.dataset.entry, b.dataset.gym);
      return;
    case 'exercise-new':
    case 'exercise-edit':
      forms.exercise(id);
      return;
    case 'graph-set':
      if (b.getAttribute('aria-pressed') === 'true') return;
      ctx.graphSet = Number(b.value);
      ctx.graphPoint = null;
      draw();
      main
        .querySelector('[data-do="graph-set"][aria-pressed="true"]')
        .focus({ preventScroll: true });
      return;
    case 'exercise-view':
      ctx.exercise = id;
      ctx.graphSet = null;
      ctx.graphPoint = null;
      draw();
      scrollPageToTop('smooth');
      return;
    case 'food-new':
    case 'food-edit':
      forms.food(id);
      return;
    case 'goals':
      forms.goals();
      return;
    case 'meal-new':
      forms.meal(id);
      return;
    case 'meal-delete':
      confirm(
        'Remove this entry?',
        'This removes the food entry from your diary. The food stays in your library.',
        'Remove entry',
        async () => {
          await save((s) => {
            s.meals = s.meals.filter((m) => m.id !== id);
          });
          toast('Entry removed');
        },
      );
      return;
    case 'weight-new':
    case 'weight-edit':
      forms.weigh(day);
      return;
    case 'weight-delete':
      forms.removeWeighIn(day);
      return;
    case 'day-prev':
    case 'day-next':
      ctx.foodDay = shiftDay(ctx.foodDay, action === 'day-prev' ? -1 : 1);
      draw();
      return;
    case 'empty-start':
      await save((s) => {
        if (!s.active)
          s.active = startSession(
            { id: 'empty', name: 'Workout', items: [] },
            s,
          );
      });
      go('run');
      return;
    case 'session-exercise':
      forms.sessionExercise();
      return;
    case 'set-add':
    case 'set-remove': {
      const { workout, entry, setId } = b.dataset;
      await save((s) => {
        const sets = activeItem(s, workout, entry).sets;
        if (action === 'set-add') {
          if (sets.length >= 100) throw Error('Maximum 100 sets per exercise.');
          sets.push(emptySet());
        } else if (
          sets.length > 1 &&
          sets.at(-1).entryId === setId &&
          !sets.at(-1).done
        )
          sets.pop();
      });
      return;
    }
    case 'start':
      return begin(id);
    case 'resume':
      closeAll();
      go('run');
      return;
    case 'exit-run':
      dialog?.close();
      go('workouts');
      return;
    case 'set-check':
      return completeSet(b);
    case 'rest-edit':
      editRest(b.dataset.workout, b.dataset.entry);
      return;
    case 'rest-add':
    case 'rest-skip': {
      if (!state.active) return;
      const { id, restSetId } = state.active;
      if (b.dataset.restSet !== restSetId) return;
      await save((s) => {
        const a = requireActive(s, id);
        if (a.restSetId !== restSetId || a.restUntil <= Date.now()) return;
        if (action === 'rest-add') a.restUntil += 15000;
        else {
          a.restUntil = 0;
          a.restSetId = null;
        }
      }, false);
      if (action === 'rest-skip') dialog?.close();
      tick();
      return;
    }
    case 'finish':
      return finish();
    case 'workout-options':
      sheet(
        'Workout options',
        '<div class="form-footer">' +
          btn('discard', 'Discard workout', 'button remove-action') +
          btn('exit-run', 'Minimize workout', 'button') +
          '</div>',
      );
      return;
    case 'discard':
      dialog?.close();
      discard();
      return;
  }
}
document.addEventListener('click', async (e) => {
  const chartPoint = e.target.closest('[data-chart-point]');
  if (chartPoint) {
    ctx.graphPoint = Number(chartPoint.dataset.chartPoint);
    draw();
    return;
  }
  const b = e.target.closest('[data-do]');
  if (!b || b.disabled || b.dataset.do === 'inline') return;
  try {
    await actions(b.dataset.do, b);
  } catch (e) {
    toast(e.message || 'Unable to complete that action.');
  }
});
document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.id === 'food-day') {
    if (el.value && el.validity.valid) {
      ctx.foodDay = el.value;
      draw();
    }
    return;
  }
  if (el.id === 'exercise-select') {
    ctx.exercise = el.value;
    ctx.graphSet = null;
    ctx.graphPoint = null;
    draw();
    return;
  }
});
async function storeSetInput(event) {
  const el = event.target;
  if (!el.dataset.set || !state?.active) return;
  const { set: key, workout, entry, setId } = el.dataset;
  const empty = el.value === '' && !el.validity.badInput;
  const uncheck = empty && el.closest('.set-line').classList.contains('done');
  if (event.type === 'change' && !uncheck) {
    if (!empty) el.reportValidity();
    return;
  }
  if (event.type === 'input' && uncheck) return;
  if (!empty && !el.validity.valid) return;
  const value = empty
    ? null
    : key === 'kg'
      ? kgWeight(el.value, state.unit)
      : el.valueAsNumber;
  try {
    await save((s) => {
      const set = findSet(activeItem(s, workout, entry), setId);
      set[key] = value;
      if (empty && set.done) {
        set.done = false;
        if (s.active.restSetId === setId) {
          s.active.restUntil = 0;
          s.active.restSetId = null;
        }
      }
    }, uncheck);
  } catch (e) {
    toast(e.message);
  }
}
document.addEventListener('input', storeSetInput);
document.addEventListener('change', storeSetInput);
window.addEventListener('hashchange', draw);
// Safari also sends native pinch gestures on touch-capable devices.
if (
  matchMedia('(any-pointer: coarse)').matches ||
  navigator.maxTouchPoints > 0
) {
  for (const type of ['gesturestart', 'gesturechange']) {
    document.addEventListener(type, (event) => event.preventDefault(), {
      passive: false,
    });
  }
}
async function syncJournal() {
  const previous = state;
  await refresh();
  if (previous?.gymId !== state.gymId) {
    closeAll();
    gyms.promptForGym();
  } else if (
    document.activeElement?.matches('[data-set]') &&
    previous.active?.id === state.active?.id
  ) {
    tick();
    return;
  }
  draw();
}
bus?.addEventListener('message', syncJournal);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state) syncJournal();
});
nav.innerHTML =
  tabs
    .map(
      (k) =>
        '<a href="#' +
        k +
        '" class="nav-link">' +
        icon(k, 17) +
        '<span>' +
        (k === 'workouts' ? 'Workout' : k[0].toUpperCase() + k.slice(1)) +
        '</span></a>',
    )
    .join('') +
  btn(
    'settings',
    icon('settings', 19) + '<span>Settings</span>',
    'nav-link settings',
    'aria-label="Settings and backups" title="Settings" aria-haspopup="dialog"',
  );
async function init() {
  try {
    await openDatabase();
    await refresh();
  } catch {
    main.innerHTML =
      '<section class="card"><h2>Local storage unavailable</h2><p>Allow site storage in this browser and reopen Form to save your journal.</p></section>';
    return;
  }
  draw();
  gyms.promptForGym();
  setInterval(tick, 300);
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .catch(() => toast('Offline setup paused. Reopen online to retry.'));
  }
}
init();
