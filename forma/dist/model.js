export const LB = 2.20462262185;
export const uid = () => crypto.randomUUID();
export const localDay = (d = new Date()) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
export const dateAt = (day) => new Date(day + 'T12:00:00');
export function shiftDay(day, amount) {
  const d = dateAt(day);
  d.setDate(d.getDate() + amount);
  return localDay(d);
}
export function monday(day) {
  return shiftDay(day, -(dateAt(day).getDay() + 6) % 7);
}
export const displayWeight = (kg, unit) =>
  Math.round(kg * (unit === 'lb' ? LB : 1) * 100) / 100;
export const kgWeight = (value, unit) =>
  Number(value) / (unit === 'lb' ? LB : 1);
export const macros = ['kcal', 'protein', 'carbs', 'fat'];

export function makeGym(name = '', gyms = []) {
  const used = new Set(gyms.map((gym) => gym.colorIndex));
  let colorIndex = 0;
  while (used.has(colorIndex)) colorIndex++;
  return {
    id: uid(),
    name,
    colorIndex,
    exercises: [],
    routines: [],
    sessions: [],
  };
}
export const gymOf = (state, id = state.gymId) =>
  state.gyms.find((g) => g.id === id);

export function initialState() {
  const gym = makeGym();
  return {
    version: 2,
    starterLibraryRemoved: true,
    gymId: gym.id,
    gyms: [gym],
    needsGymName: false,
    unit: 'kg',
    goals: { kcal: 2000, protein: 120, carbs: 250, fat: 60 },
    active: null,
    foods: [],
    meals: [],
    weights: [],
  };
}

// These fixed IDs appeared only in older installations. User-created IDs are UUIDs.
const oldExercises = [
  { id: 'goblet-squat', name: 'Goblet squat', reps: 10, rest: 90 },
  { id: 'dumbbell-press', name: 'Dumbbell bench press', reps: 8, rest: 90 },
  { id: 'cable-row', name: 'Seated cable row', reps: 10, rest: 60 },
];

function originalTargets(row, original) {
  return (
    row.sets === 3 &&
    row.rir === 2 &&
    row.reps === original.reps &&
    row.rest === original.rest &&
    (row.kg === undefined || row.kg === 0)
  );
}

function removeStarterLibrary(journal) {
  if (journal.starterLibraryRemoved === true) return;
  // Deleting a library exercise also removed its row from the original routine.
  const remaining = oldExercises.filter((o) =>
    journal.exercises.some((e) => e.id === o.id),
  );
  journal.routines = journal.routines.filter((r) => {
    const original =
      r.id === 'full-body' &&
      r.name === 'Full Body A' &&
      r.items.length === remaining.length &&
      r.items.every(
        (item, i) =>
          item.exerciseId === remaining[i].id &&
          originalTargets(item, remaining[i]),
      );
    return !original;
  });
  const inRoutine = new Set(
    journal.routines.flatMap((r) => r.items.map((i) => i.exerciseId)),
  );
  journal.exercises = journal.exercises.filter((e) => {
    const original = oldExercises.find((o) => o.id === e.id);
    return (
      !original ||
      inRoutine.has(e.id) ||
      e.name !== original.name ||
      !originalTargets(e, original)
    );
  });
  // Sessions store their own exercise names and sets, including progression history.
  journal.starterLibraryRemoved = true;
}

function upgradeJournal(state) {
  if (state.version === 2) return state;
  if (state.version !== 1) throw Error('Unsupported journal version.');
  removeStarterLibrary(state);
  const { exercises, routines, sessions, ...journal } = state;
  const gym = { ...makeGym(), exercises, routines, sessions };
  return {
    ...journal,
    version: 2,
    gymId: gym.id,
    gyms: [gym],
    needsGymName: Boolean(journal.active || routines.length || sessions.length),
  };
}

export function emptySet() {
  return { kg: null, reps: null, rir: null, done: false };
}

export function sessionExerciseItem(exercise, targets = exercise) {
  return {
    exerciseId: exercise.id,
    name: exercise.name,
    rest: targets.rest,
    sets: Array.from({ length: targets.sets }, emptySet),
  };
}

export function startSession(routine, state) {
  const gym = gymOf(state);
  return {
    id: uid(),
    name: routine.name,
    routineId: routine.id,
    day: localDay(),
    started: Date.now(),
    restUntil: 0,
    items: routine.items.map((item) =>
      sessionExerciseItem(
        gym.exercises.find((e) => e.id === item.exerciseId),
        item,
      ),
    ),
  };
}
export const doneSets = (session) =>
  session.items.flatMap((e) => e.sets.filter((s) => s.done));
export function keyWorkoutRows(workout) {
  let changed = false;
  for (const item of workout.items) {
    for (const row of [item, ...item.sets]) {
      if (!row.entryId) {
        row.entryId = uid();
        changed = true;
      }
    }
  }
  return changed;
}
export function weeklyWeights(weights) {
  const weeks = new Map();
  for (const w of weights) {
    const key = monday(w.day);
    const bucket = weeks.get(key) || { day: key, sum: 0, count: 0 };
    bucket.sum += w.kg;
    bucket.count++;
    weeks.set(key, bucket);
  }
  return [...weeks.values()]
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((w) => ({ ...w, value: w.sum / w.count }));
}
export function progression(sessions, exerciseId) {
  const sets = [];
  const chronological = [...sessions].sort(
    (a, b) =>
      a.day.localeCompare(b.day) || a.started - b.started || a.ended - b.ended,
  );
  for (const session of chronological) {
    for (const item of session.items) {
      if (item.exerciseId !== exerciseId) continue;
      item.sets.forEach((set, index) => {
        if (set.done)
          sets.push({
            day: session.day,
            time: session.started,
            setNumber: index + 1,
            kg: set.kg,
            reps: set.reps,
          });
      });
    }
  }
  return sets;
}
export function dailyNutrition(meals, day) {
  return meals
    .filter((m) => m.day === day)
    .reduce(
      (totals, m) => {
        macros.forEach((k) => (totals[k] += m[k] * m.servings));
        return totals;
      },
      { kcal: 0, protein: 0, carbs: 0, fat: 0 },
    );
}

const numeric = (x, min = 0, max = 1e8) =>
  typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
const integer = (x, min, max) => Number.isInteger(x) && numeric(x, min, max);
const nameOk = (x) =>
  typeof x === 'string' && x.trim().length > 0 && x.length <= 100;
const idOk = (x) => typeof x === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(x);
const dayOk = (x) =>
  typeof x === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(x) &&
  localDay(dateAt(x)) === x;
const planOk = (x) => integer(x.sets, 1, 100) && integer(x.rest, 0, 3600);
const nutritionOk = (x) => macros.every((k) => numeric(x[k], 0, 1000000));
const unique = (a, key) => new Set(a.map((x) => x[key])).size === a.length;
const namedListOk = (list) =>
  Array.isArray(list) &&
  list.every((x) => idOk(x.id) && nameOk(x.name)) &&
  unique(list, 'id');

function sessionOk(x) {
  return (
    idOk(x.id) &&
    nameOk(x.name) &&
    idOk(x.routineId) &&
    dayOk(x.day) &&
    numeric(x.started, 1, 1e14) &&
    numeric(x.restUntil, 0, 1e14) &&
    (x.restSetId == null || idOk(x.restSetId)) &&
    Array.isArray(x.items) &&
    unique(
      x.items.filter((item) => item.entryId !== undefined),
      'entryId',
    ) &&
    x.items.every(
      (i) =>
        idOk(i.exerciseId) &&
        (i.entryId === undefined || idOk(i.entryId)) &&
        nameOk(i.name) &&
        integer(i.rest, 0, 3600) &&
        Array.isArray(i.sets) &&
        i.sets.length > 0 &&
        unique(
          i.sets.filter((set) => set.entryId !== undefined),
          'entryId',
        ) &&
        i.sets.every(
          (set) =>
            (integer(set.reps, 1, 999) || (set.reps === null && !set.done)) &&
            (integer(set.rir, 0, 20) || (set.rir === null && !set.done)) &&
            (numeric(set.kg, 0, 100000) || (set.kg === null && !set.done)) &&
            typeof set.done === 'boolean' &&
            (set.entryId === undefined || idOk(set.entryId)),
        ),
    )
  );
}

function trainingOk(gym) {
  if (
    !namedListOk(gym.exercises) ||
    !namedListOk(gym.routines) ||
    !namedListOk(gym.sessions)
  )
    return false;
  const exerciseIds = new Set(gym.exercises.map((e) => e.id));
  return (
    gym.exercises.every(planOk) &&
    gym.routines.every(
      (r) =>
        Array.isArray(r.items) &&
        r.items.every((i) => exerciseIds.has(i.exerciseId) && planOk(i)),
    ) &&
    gym.sessions.every(
      (x) =>
        sessionOk(x) &&
        doneSets(x).length > 0 &&
        numeric(x.ended, x.started, 1e14),
    )
  );
}

function gymsOk(s) {
  if (s.version === 1) return trainingOk(s);
  if (s.version !== 2 || !Array.isArray(s.gyms) || !gymOf(s)) return false;
  const names = new Set();
  for (const gym of s.gyms) {
    if (gym.colorIndex !== undefined && !integer(gym.colorIndex, 0, 1e8))
      return false;
    const unnamed = s.gyms.length === 1 && gym.name === '';
    if (!idOk(gym.id) || (!unnamed && !nameOk(gym.name)) || !trainingOk(gym))
      return false;
    names.add(gym.name.trim().toLowerCase());
  }
  return (
    unique(s.gyms, 'id') &&
    names.size === s.gyms.length &&
    (s.needsGymName === undefined || typeof s.needsGymName === 'boolean') &&
    (!s.needsGymName || gymOf(s).name === '')
  );
}

export function validState(s) {
  try {
    return (
      ['kg', 'lb'].includes(s.unit) &&
      nutritionOk(s.goals) &&
      macros.every((k) => s.goals[k] > 0) &&
      gymsOk(s) &&
      namedListOk(s.foods) &&
      s.foods.every((f) => nameOk(f.portion) && nutritionOk(f)) &&
      namedListOk(s.meals) &&
      s.meals.every(
        (m) =>
          idOk(m.foodId) &&
          nameOk(m.portion) &&
          dayOk(m.day) &&
          numeric(m.servings, 0.01, 1000) &&
          nutritionOk(m),
      ) &&
      Array.isArray(s.weights) &&
      unique(s.weights, 'day') &&
      s.weights.every((w) => dayOk(w.day) && numeric(w.kg, 0.01, 2000)) &&
      (s.active === null || sessionOk(s.active))
    );
  } catch {
    return false;
  }
}

let database;
export function openDatabase() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('forma-journal', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('journal');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      database = req.result;
      resolve();
    };
  });
}
// Read the current journal inside the write transaction so other open tabs cannot overwrite newer entries.
export function updateJournal(change) {
  return new Promise((resolve, reject) => {
    const tx = database.transaction('journal', 'readwrite');
    const store = tx.objectStore('journal'),
      req = store.get('state');
    let result, problem;
    req.onsuccess = () => {
      try {
        const stored = req.result;
        result = stored ? upgradeJournal(stored) : initialState();
        const migrated = result !== stored;
        const replacement = change?.(result);
        if (replacement) result = upgradeJournal(replacement);
        // Older sessions identify rows by position. Give each occurrence a stable
        // identity before displaying it, including duplicate exercises in a workout.
        const keyed = result.active && keyWorkoutRows(result.active);
        if (change || migrated || keyed) store.put(result, 'state');
      } catch (e) {
        problem = e;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = tx.onerror = () =>
      reject(problem || tx.error || new Error('Storage is unavailable.'));
  });
}
