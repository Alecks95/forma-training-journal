import {
  localDay,
  gymOf,
  dateAt,
  monday,
  shiftDay,
  displayWeight,
  doneSets,
  weeklyWeights,
  progression,
  dailyNutrition,
} from './model.js';
import {
  icon,
  esc,
  fmt,
  clockText,
  dateText,
  btn,
  smallBtn,
  pill,
  head,
  sect,
  plot,
} from './ui.js';
import { restControls, resumeRest } from './rest.js';
const tabs = ['workouts', 'history', 'exercises', 'nutrition', 'weight'];
export { tabs };
const day = () => localDay();
const plus = (action, label, extra = '') =>
  btn(action, icon('plus', 16) + label, 'primary', extra);
const link = (action, label, extra = '') =>
  btn(action, label, 'text-btn', extra);
const idAttr = (id) => 'data-id="' + esc(id) + '"';
const meter = (v, goal) =>
  '<div class="meter"><i style="width:' +
  Math.min(100, Math.max(0, (v / goal) * 100)) +
  '%"></i></div>';
const boxIcon = (i) => '<span class="metric-icon">' + icon(i, 19) + '</span>';
const infoRow = (glyph, title, sub) =>
  '<div class="empty-row"><span class="row-icon">' +
  icon(glyph) +
  '</span><div><strong>' +
  esc(title) +
  '</strong>' +
  sub +
  '</div></div>';
const rows = (content) => '<div class="list">' + content + '</div>';
const rowInner = (glyph, title, sub) =>
  '<div class="row-main"><span class="row-icon">' +
  icon(glyph, 18) +
  '</span><div><strong>' +
  esc(title) +
  '</strong><small>' +
  esc(sub) +
  '</small></div></div>';
function listRow(glyph, title, sub, actions = '') {
  return (
    '<div class="row">' +
    rowInner(glyph, title, sub) +
    '<div class="row-icons">' +
    actions +
    '</div></div>'
  );
}
const setCount = (count) => count + (count === 1 ? ' set' : ' sets');
const sortedSessions = (s) => [...s.sessions].sort((a, b) => b.ended - a.ended);
const gymColors = [
  '#ffda44',
  '#8ad6c2',
  '#a8c9ff',
  '#ffb496',
  '#d2b4ff',
  '#f39dc1',
];

function gymColor(gym) {
  const i = gym.colorIndex ?? 0;
  return gymColors[i] || 'hsl(' + ((i * 137.5) % 360) + ' 68% 76%)';
}

// Both calendars include every gym. Exercise progression uses only the selected one.
function activityBetween(s, first, last) {
  const sessions = [];
  const byDay = new Map();
  for (const gym of s.gyms) {
    for (const workout of gym.sessions) {
      if (workout.day < first || workout.day > last) continue;
      const activity = { workout, gym };
      sessions.push(activity);
      if (!byDay.has(workout.day)) byDay.set(workout.day, []);
      byDay.get(workout.day).push(activity);
    }
  }
  sessions.sort((a, b) => b.workout.ended - a.workout.ended);
  return { sessions, byDay };
}

function dayColor(entries) {
  const gyms = [...new Set(entries.map(({ gym }) => gym))];
  if (gyms.length === 1) return gymColor(gyms[0]);
  const slice = 100 / gyms.length;
  const stops = gyms.map(
    (gym, i) => gymColor(gym) + ' ' + i * slice + '% ' + (i + 1) * slice + '%',
  );
  return 'linear-gradient(120deg,' + stops.join(',') + ')';
}

function gymLegend(s, sessions) {
  if (s.gyms.length < 2 || !sessions.length) return '';
  const shown = new Set(sessions.map(({ gym }) => gym));
  return (
    '<div class="gym-key">' +
    s.gyms
      .filter((g) => shown.has(g))
      .map(
        (g) =>
          '<span style="--gym-color:' +
          gymColor(g) +
          '">' +
          esc(g.name) +
          '</span>',
      )
      .join('') +
    '</div>'
  );
}

function daySessions(list) {
  return rows(
    list
      .map(({ workout: w, gym }) =>
        btn(
          'session-detail',
          rowInner(
            'workouts',
            w.name,
            (gym.name ? gym.name + ' · ' : '') +
              new Date(w.started).toLocaleTimeString(undefined, {
                hour: 'numeric',
                minute: '2-digit',
              }) +
              ' · ' +
              setCount(doneSets(w).length),
          ) + icon('chevron', 16),
          'row row-link',
          idAttr(w.id) +
            ' data-gym="' +
            gym.id +
            '" style="--gym-color:' +
            gymColor(gym) +
            '"',
        ),
      )
      .join(''),
  );
}
function routineRow(r, s, expanded) {
  const items = r.items
    .map((item) => {
      const exercise = s.exercises.find((e) => e.id === item.exerciseId);
      return (
        '<li><strong>' +
        esc(exercise.name) +
        '</strong><small>' +
        setCount(item.sets) +
        ' · ' +
        clockText(item.rest) +
        ' rest</small></li>'
      );
    })
    .join('');
  const edit = btn('routine-edit', 'Edit routine', 'button', idAttr(r.id));
  let start = '';
  if (!s.active && items)
    start = btn(
      'start',
      icon('play', 15) + 'Start routine',
      'start-routine',
      idAttr(r.id),
    );
  else if (s.active?.routineId === r.id)
    start = btn('resume', 'Resume workout', 'start-routine');
  const panelId = 'routine-panel-' + esc(r.id);
  return (
    '<div class="routine">' +
    btn(
      'routine-toggle',
      '<span class="routine-icon">' +
        icon('routine', 21) +
        '</span><strong>' +
        esc(r.name) +
        '</strong>' +
        icon('chevron', 17),
      'routine-toggle',
      idAttr(r.id) +
        ' aria-expanded="' +
        expanded +
        '" aria-controls="' +
        panelId +
        '"',
    ) +
    '<div class="routine-panel" id="' +
    panelId +
    '"' +
    (expanded ? '' : ' inert') +
    '><div class="routine-detail">' +
    (items
      ? '<ul class="routine-lines">' + items + '</ul>'
      : '<p class="subhead">No exercises in this routine.</p>') +
    '<div class="button-row">' +
    start +
    edit +
    '</div></div></div></div>'
  );
}
function gymButton(s) {
  return btn(
    'gyms',
    icon('pin', 17) +
      '<span>' +
      esc(s.name || 'My gym') +
      '</span>' +
      icon('down', 15),
    'gym-button',
    'aria-haspopup="dialog"',
  );
}

function weeklyActivity(s) {
  const today = day();
  const first = monday(today);
  const { sessions: week, byDay } = activityBetween(s, first, today);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = shiftDay(first, i);
    const trained = byDay.get(date);
    const current = date === today ? ' aria-current="date"' : '';
    const name = dateText(date, { weekday: 'short' });
    const label =
      '<small>' +
      name +
      '</small><strong>' +
      dateAt(date).getDate() +
      '</strong>';
    if (!trained)
      return '<span class="week-day"' + current + '>' + label + '</span>';
    return btn(
      'week-day',
      label,
      'week-day trained',
      'data-day="' +
        date +
        '" style="--gym-color:' +
        dayColor(trained) +
        '"' +
        current +
        ' aria-label="View workouts on ' +
        dateText(date) +
        '"',
    );
  }).join('');
  return (
    '<section class="week-strip"><div class="row-between"><h2>This week</h2><small>' +
    week.length +
    (week.length === 1 ? ' workout' : ' workouts') +
    '</small></div><div class="week-days">' +
    days +
    '</div>' +
    gymLegend(s, week) +
    '</section>'
  );
}

function libraryEmpty(glyph, title, copy, action, label) {
  return (
    '<div class="library-empty"><div class="empty-art" aria-hidden="true">' +
    '<span>' +
    icon(glyph, 42) +
    '</span></div><h3>' +
    title +
    '</h3><p>' +
    copy +
    '</p>' +
    plus(action, label) +
    '</div>'
  );
}

function workoutScreen(s, c) {
  const launch = s.active
    ? btn(
        'resume',
        icon('play', 17) +
          '<span>Resume ' +
          esc(s.active.name) +
          '</span>' +
          resumeRest(s.active),
        'primary launch',
      )
    : btn(
        'empty-start',
        icon('play', 17) + 'Start empty workout',
        'primary launch',
      );
  const routines = s.routines.length
    ? sect(
        'My routines',
        btn('routine-new', icon('plus', 17) + 'New routine', 'button compact'),
      ) +
      '<div class="routines">' +
      s.routines.map((r) => routineRow(r, s, c.routine === r.id)).join('') +
      '</div>'
    : libraryEmpty(
        'routine',
        'Create your first routine',
        'Save exercises, sets and rest times so you can start your next workout in a tap.',
        'routine-new',
        'New routine',
      );
  return (
    head('Workout', gymButton(s)) +
    '<div class="workout-layout"><div class="quick-start">' +
    weeklyActivity(s) +
    launch +
    '</div><section class="routine-section">' +
    routines +
    '</section></div>'
  );
}
function stat(label, value) {
  return (
    '<div><small>' + label + '</small><strong>' + value + '</strong></div>'
  );
}
function historyScreen(s, c) {
  const today = day();
  const month = c.historyMonth || today.slice(0, 7);
  const first = month + '-01';
  const start = dateAt(first);
  const next = new Date(start.getFullYear(), start.getMonth() + 1, 1, 12);
  const daysInMonth = new Date(
    start.getFullYear(),
    start.getMonth() + 1,
    0,
  ).getDate();
  const offset = (start.getDay() + 6) % 7;
  const { sessions, byDay } = activityBetween(
    s,
    first,
    shiftDay(localDay(next), -1),
  );
  const monthName = dateText(first, { month: 'long', year: 'numeric' });
  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    .map((d) => '<span class="weekday">' + d + '</span>')
    .join('');
  const selectedDay = byDay.has(c.historyDay)
    ? c.historyDay
    : sessions[0]?.workout.day;
  const cells = Array.from({ length: daysInMonth }, (_, i) => {
    const date = month + '-' + String(i + 1).padStart(2, '0');
    const entries = byDay.get(date);
    const count = entries?.length;
    const cls = 'calendar-day' + (date === today ? ' today' : '');
    const current = date === today ? ' aria-current="date"' : '';
    const firstColumn =
      i === 0 ? ' style="grid-column-start:' + (offset + 1) + '"' : '';
    if (!count)
      return (
        '<span class="' +
        cls +
        '"' +
        firstColumn +
        current +
        '>' +
        (i + 1) +
        '</span>'
      );
    return btn(
      'history-day',
      String(i + 1),
      cls + ' trained',
      'data-day="' +
        date +
        '" aria-label="' +
        dateText(date, { month: 'long', day: 'numeric', year: 'numeric' }) +
        ', ' +
        count +
        (count === 1 ? ' workout' : ' workouts') +
        '" aria-pressed="' +
        (date === selectedDay) +
        '"' +
        current +
        ' style="--gym-color:' +
        dayColor(entries) +
        ';' +
        (i === 0 ? 'grid-column-start:' + (offset + 1) : '') +
        '"',
    );
  }).join('');
  const selected = sessions.filter(
    ({ workout }) => workout.day === selectedDay,
  );
  const sets = sessions.reduce(
    (total, { workout: w }) => total + doneSets(w).length,
    0,
  );
  const minutes = sessions.reduce(
    (total, { workout: w }) =>
      total + Math.max(1, Math.round((w.ended - w.started) / 60000)),
    0,
  );
  return (
    head('History') +
    '<div class="activity-history"><section class="activity-calendar" aria-label="Workout calendar"><div class="card-top">' +
    '<h2 aria-live="polite">' +
    monthName +
    '</h2><div class="button-row">' +
    smallBtn(
      'history-month',
      'Previous month',
      'left',
      'data-month="' + shiftDay(first, -1).slice(0, 7) + '"',
    ) +
    smallBtn(
      'history-month',
      'Next month',
      'chevron',
      'data-month="' +
        localDay(next).slice(0, 7) +
        '"' +
        (month >= today.slice(0, 7) ? ' disabled' : ''),
    ) +
    '</div></div><div class="calendar-grid">' +
    weekdays +
    cells +
    '</div>' +
    gymLegend(s, sessions) +
    '<div class="month-stats">' +
    stat('Workouts', fmt(sessions.length)) +
    stat('Sets', fmt(sets)) +
    stat('Minutes', fmt(minutes)) +
    '</div></section><section class="day-detail">' +
    (selected.length
      ? sect(
          dateText(selectedDay, {
            weekday: 'long',
            month: 'short',
            day: 'numeric',
          }),
        ) + daySessions(selected)
      : infoRow(
          'calendar',
          'No workouts this month',
          'Completed workouts appear here.',
        )) +
    '</section></div>'
  );
}
function nutrition(s, c) {
  const d = c.foodDay,
    t = dailyNutrition(s.meals, d),
    entries = s.meals.filter((m) => m.day === d).reverse();
  const dateNav =
    '<div class="date-nav">' +
    smallBtn('day-prev', 'Previous day', 'left') +
    '<label class="food-date">' +
    icon('calendar', 17) +
    (d === day()
      ? 'Today'
      : dateText(d, { month: 'short', day: 'numeric', year: 'numeric' })) +
    '<input class="date-control" aria-label="Food log date" type="date" id="food-day" value="' +
    esc(d) +
    '" max="' +
    day() +
    '"></label>' +
    smallBtn('day-next', 'Next day', 'chevron', d >= day() ? 'disabled' : '') +
    '</div>';
  return (
    head('Nutrition', plus('meal-new', 'Log food')) +
    '<section class="intake"><div class="row-between">' +
    dateNav +
    link('goals', 'Edit goals') +
    '</div><div class="nutrients"><div class="calorie-ring" style="--intake:' +
    Math.min(100, (t.kcal / s.goals.kcal) * 100) +
    '%"><div><strong>' +
    fmt(t.kcal) +
    '</strong><small>of ' +
    fmt(s.goals.kcal) +
    ' kcal</small></div></div><div class="macros">' +
    ['protein', 'carbs', 'fat']
      .map(
        (k) =>
          '<div><div class="row-between"><strong>' +
          k[0].toUpperCase() +
          k.slice(1) +
          '</strong><small>' +
          fmt(t[k]) +
          ' / ' +
          fmt(s.goals[k]) +
          ' g</small></div>' +
          meter(t[k], s.goals[k]) +
          '</div>',
      )
      .join('') +
    '</div></div></section><div class="food-lists"><section>' +
    sect('Food diary') +
    rows(
      entries.length
        ? entries
            .map((m) =>
              listRow(
                'nutrition',
                m.name,
                fmt(m.servings) +
                  ' × ' +
                  m.portion +
                  ' · ' +
                  fmt(m.kcal * m.servings) +
                  ' kcal',
                smallBtn(
                  'meal-delete',
                  'Remove food entry',
                  'bin',
                  idAttr(m.id),
                ),
              ),
            )
            .join('')
        : infoRow(
            'nutrition',
            'No food logged',
            'Choose a saved food and enter your servings.',
          ),
    ) +
    '</section><section>' +
    sect(
      'Food library',
      btn('food-new', icon('plus', 15) + 'New food', 'button'),
    ) +
    rows(
      s.foods.length
        ? s.foods
            .map((f) =>
              listRow(
                'leaf',
                f.name,
                f.portion + ' · ' + fmt(f.kcal) + ' kcal',
                smallBtn('food-edit', 'Edit ' + f.name, 'edit', idAttr(f.id)) +
                  smallBtn('meal-new', 'Log ' + f.name, 'plus', idAttr(f.id)),
              ),
            )
            .join('')
        : infoRow(
            'leaf',
            'Your reusable foods',
            'Save a food once with its portion, calories and macros.',
          ),
    ) +
    '</section></div>'
  );
}
function weight(s) {
  const ws = weeklyWeights(s.weights),
    start = monday(day()),
    curr = ws.find((w) => w.day === start),
    prev = ws.find((w) => w.day === shiftDay(start, -7)),
    diff = curr && prev ? displayWeight(curr.value - prev.value, s.unit) : null;
  const list = [...s.weights].sort((a, b) => b.day.localeCompare(a.day));
  const val = (w) =>
    w ? fmt(displayWeight(w.value, s.unit)) + ' ' + s.unit : '—';
  return (
    head('Body weight', plus('weight-new', 'Log weight')) +
    '<section class="weight-summary"><div class="card-top"><h2>Weekly average</h2>' +
    '<small>Mon – Sun</small></div><div class="week-values">' +
    stat('This week', val(curr)) +
    stat('Last week', val(prev)) +
    stat(
      'Difference',
      diff === null ? '—' : (diff > 0 ? '+' : '') + fmt(diff) + ' ' + s.unit,
    ) +
    '</div>' +
    (ws.length
      ? plot(
          ws.map((w) => ({ ...w, value: displayWeight(w.value, s.unit) })),
          s.unit,
        )
      : '') +
    '</section>' +
    sect('Weigh-ins') +
    rows(
      list.length
        ? list
            .map((w) =>
              listRow(
                'weight',
                fmt(displayWeight(w.kg, s.unit)) + ' ' + s.unit,
                dateText(w.day, {
                  weekday: 'long',
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                }),
                smallBtn(
                  'weight-edit',
                  'Edit weigh-in',
                  'edit',
                  'data-day="' + w.day + '"',
                ) +
                  smallBtn(
                    'weight-delete',
                    'Delete weigh-in',
                    'bin',
                    'data-day="' + w.day + '"',
                  ),
              ),
            )
            .join('')
        : infoRow(
            'weight',
            'No weigh-ins yet',
            'Log your weight to start your weekly average.',
          ),
    )
  );
}
function exercises(s, c) {
  const library = new Map(s.exercises.map((e) => [e.id, e]));
  // Deleted library entries can still have recorded sets in History.
  for (const w of sortedSessions(s)) {
    for (const item of w.items) {
      if (!library.has(item.exerciseId) && item.sets.some((set) => set.done)) {
        library.set(item.exerciseId, {
          id: item.exerciseId,
          name: item.name + ' (history)',
        });
      }
    }
  }
  const current = library.get(c.exercise) || library.values().next().value;
  const history = current ? progression(s.sessions, current.id) : [];
  const setNumbers = [...new Set(history.map((p) => p.setNumber))].sort(
    (a, b) => a - b,
  );
  const setNumber = setNumbers.includes(c.graphSet)
    ? c.graphSet
    : setNumbers[0];
  const points = history.filter((p) => p.setNumber === setNumber);
  const selected = Math.min(
    c.graphPoint ?? points.length - 1,
    points.length - 1,
  );
  const point = points[selected];
  const setSelector = point
    ? '<div class="set-filter space-top" role="group" aria-label="Set number">' +
      setNumbers
        .map((n) =>
          btn(
            'graph-set',
            'Set ' + n,
            'button',
            'value="' + n + '" aria-pressed="' + (n === setNumber) + '"',
          ),
        )
        .join('') +
      '</div>'
    : '';
  const options = [...library.values()]
    .map(
      (e) =>
        '<option value="' +
        e.id +
        '" ' +
        (e.id === current?.id ? 'selected' : '') +
        '>' +
        esc(e.name) +
        '</option>',
    )
    .join('');
  return (
    head('Exercises', gymButton(s)) +
    (current
      ? '<div class="progress-view"><label class="field"><span>Exercise progression</span><select id="exercise-select" class="select">' +
        options +
        '</select></label>' +
        setSelector +
        (point
          ? '<div class="selected-day">' +
            dateText(point.day, {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            }) +
            '</div>'
          : '') +
        '<div class="grid2">' +
        [
          ['kg', 'Weight', s.unit],
          ['reps', 'Reps', 'reps'],
        ]
          .map(
            ([k, title, unit]) =>
              '<section class="card"><div class="card-top"><h3>' +
              boxIcon(k === 'kg' ? 'workouts' : 'activity') +
              title +
              '</h3>' +
              pill(
                point
                  ? fmt(
                      k === 'kg' ? displayWeight(point.kg, s.unit) : point.reps,
                    ) +
                      ' ' +
                      unit
                  : unit,
              ) +
              '</div>' +
              plot(
                points.map((p) => ({
                  ...p,
                  value: k === 'kg' ? displayWeight(p.kg, s.unit) : p.reps,
                })),
                unit,
                { selectedPoint: selected },
              ) +
              '</section>',
          )
          .join('') +
        '</div></div>'
      : '') +
    (s.exercises.length
      ? sect(
          'Exercise library',
          btn(
            'exercise-new',
            icon('plus', 16) + 'New exercise',
            'button compact',
          ),
        )
      : '') +
    rows(
      s.exercises.length
        ? s.exercises
            .map((e) =>
              listRow(
                'workouts',
                e.name,
                setCount(e.sets) + ' · ' + clockText(e.rest) + ' rest',
                smallBtn(
                  'exercise-view',
                  'View ' + e.name + ' progress',
                  'exercises',
                  idAttr(e.id),
                ) +
                  smallBtn(
                    'exercise-edit',
                    'Edit ' + e.name,
                    'edit',
                    idAttr(e.id),
                  ),
              ),
            )
            .join('')
        : libraryEmpty(
            'workouts',
            'Build your exercise library',
            'Save a movement to use in your routines and track each set over time.',
            'exercise-new',
            'New exercise',
          ),
    )
  );
}
function previousSets(s, id) {
  for (const w of sortedSessions(s)) {
    const sets = w.items
      .filter((e) => e.exerciseId === id)
      .flatMap((e) => e.sets);
    if (sets.some((t) => t.done)) return sets;
  }
  return [];
}
function activeExercise(s, item) {
  const entry =
    'data-entry="' + item.entryId + '" data-workout="' + s.active.id + '"';
  const previous = previousSets(s, item.exerciseId);
  const tableHead =
    '<div class="set-line set-labels"><span>Set</span><span>Previous</span><span>' +
    s.unit +
    '</span><span>Reps</span><span>RIR</span><span>' +
    icon('check', 15) +
    '</span></div>';
  const rows = item.sets
    .map((t, j) => {
      const prev = previous[j],
        data = entry + ' data-set-id="' + t.entryId + '"',
        prevText = prev?.done
          ? fmt(displayWeight(prev.kg, s.unit)) +
            ' × ' +
            prev.reps +
            (prev.rir == null
              ? ''
              : '<small> ' + fmt(prev.rir) + ' RIR</small>')
          : '—';
      const inputs = [
        ['kg', t.kg == null ? '' : displayWeight(t.kg, s.unit)],
        ['reps', t.reps ?? ''],
        ['rir', t.rir ?? ''],
      ]
        .map(
          ([key, v]) =>
            '<input type="number" inputmode="' +
            (key === 'kg' ? 'decimal' : 'numeric') +
            '" aria-label="' +
            esc(item.name) +
            ' set ' +
            (j + 1) +
            ' ' +
            (key === 'kg' ? s.unit : key) +
            '" value="' +
            v +
            '" min="' +
            (key === 'reps' ? 1 : 0) +
            '" max="' +
            (key === 'reps' ? 999 : key === 'rir' ? 20 : 100000) +
            '" step="' +
            (key === 'kg' ? 'any' : 1) +
            '" placeholder="—" ' +
            (key === 'kg' ? 'title="Enter 0 for bodyweight" ' : '') +
            'required data-set="' +
            key +
            '" ' +
            data +
            '>',
        )
        .join('');
      return (
        '<div class="set-line ' +
        (t.done ? 'done' : '') +
        '"><span class="set-number">' +
        (j + 1) +
        '</span><span class="previous">' +
        prevText +
        '</span>' +
        inputs +
        btn(
          'set-check',
          icon('check', 18),
          'set-check',
          'aria-label="' +
            (t.done ? 'Uncheck' : 'Complete') +
            ' set ' +
            (j + 1) +
            ' of ' +
            esc(item.name) +
            '" aria-pressed="' +
            t.done +
            '" ' +
            data,
        ) +
        '</div>'
      );
    })
    .join('');
  return (
    '<section class="run-card"><div class="card-top"><h3>' +
    esc(item.name) +
    '</h3><div class="button-row">' +
    restControls(s.active, item, entry) +
    smallBtn('manage-exercise', 'Manage ' + item.name, 'menu', entry) +
    '</div></div>' +
    tableHead +
    rows +
    '<div class="set-actions">' +
    btn('set-add', icon('plus', 14) + 'Add set', 'text-btn', entry) +
    (item.sets.length > 1 && !item.sets.at(-1).done
      ? btn(
          'set-remove',
          'Remove last set',
          'muted-action',
          entry + ' data-set-id="' + item.sets.at(-1).entryId + '"',
        )
      : '') +
    '</div></section>'
  );
}
export function runner(s) {
  const a = s.active;
  if (!a) return workoutScreen(s, {});
  const done = doneSets(a),
    total = a.items.reduce((n, i) => n + i.sets.length, 0);
  const volume = done.reduce((sum, t) => sum + t.kg * t.reps, 0);
  return (
    '<div class="run-location">' +
    btn('exit-run', icon('down', 16) + 'Minimize', 'text-btn') +
    '<span>' +
    esc(s.name) +
    '</span></div>' +
    head(
      a.name,
      btn('finish', 'Finish', 'finish-button', done.length ? '' : 'disabled'),
    ) +
    '<div class="run-summary"><div><small>Duration</small><strong id="elapsed">' +
    clockText(Math.max(0, Math.floor((Date.now() - a.started) / 1000))) +
    '</strong></div><div><small>Volume</small><strong>' +
    fmt(displayWeight(volume, s.unit)) +
    ' ' +
    s.unit +
    '</strong></div><div><small>Sets</small><strong>' +
    done.length +
    ' / ' +
    total +
    '</strong></div></div>' +
    meter(done.length, total || 1) +
    (a.items.length
      ? '<div class="session-exercises">' +
        a.items.map((i) => activeExercise(s, i)).join('') +
        '</div>'
      : '<p class="subhead">Add your first exercise to start logging sets.</p>') +
    '<div class="run-footer">' +
    btn(
      'session-exercise',
      icon('plus', 16) + 'Add exercise',
      'start-routine',
    ) +
    btn(
      'workout-options',
      icon('menu', 20),
      'icon-button more-actions',
      'aria-label="Workout options"',
    ) +
    '</div>'
  );
}
export function renderView(route, s, c) {
  const gym = gymOf(s);
  return (
    {
      workouts: workoutScreen,
      history: historyScreen,
      nutrition,
      weight,
      exercises,
      run: runner,
    }[route] || workoutScreen
  )(
    {
      ...s,
      name: gym.name,
      exercises: gym.exercises,
      routines: gym.routines,
      sessions: gym.sessions,
    },
    c,
  );
}
