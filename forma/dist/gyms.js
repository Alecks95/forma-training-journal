import { gymOf, makeGym } from './model.js';
import { btn, esc, field, icon, smallBtn } from './ui.js';

function summary(gym) {
  const count = (n, item) => n + ' ' + item + (n === 1 ? '' : 's');
  return [
    count(gym.routines.length, 'routine'),
    count(gym.exercises.length, 'exercise'),
    count(gym.sessions.length, 'workout'),
  ].join(' · ');
}

function findGym(journal, id) {
  const gym = journal.gyms.find((g) => g.id === id);
  if (!gym) throw Error('This gym has been removed.');
  return gym;
}

const locked = 'Finish or discard your current workout to switch gyms.';

export function buildGyms({
  state,
  save,
  form,
  confirm,
  sheet,
  toast,
  closeAll,
}) {
  async function select(id) {
    if (id !== state().gymId) {
      await save((s) => {
        if (s.active) throw Error(locked);
        s.gymId = findGym(s, id).id;
      });
    }
    closeAll();
  }

  function remove(gym) {
    confirm(
      'Remove “' + gym.name + '”?',
      'Permanently delete all training data for this gym? ' +
        summary(gym) +
        '.',
      'Remove gym',
      async () => {
        await save((s) => {
          const current = findGym(s, gym.id);
          if (current.id === s.gymId && s.active)
            throw Error(
              'Finish or discard your workout before removing this gym.',
            );
          if (current.name !== gym.name || summary(current) !== summary(gym))
            throw Error(
              'The records at this gym changed. Reopen it to review them.',
            );
          s.gyms = s.gyms.filter((g) => g.id !== gym.id);
          if (!s.gyms.length) s.gyms.push(makeGym());
          if (s.gymId === gym.id) s.gymId = s.gyms[0].id;
        });
        closeAll();
        toast('Gym removed');
      },
    );
  }

  function edit(id) {
    const gym = id ? findGym(state(), id) : null;
    const first = gym && !gym.name;
    const intro =
      first && (gym.sessions.length || gym.routines.length || state().active)
        ? 'Where did you train? Your existing workouts, routines and exercises will be grouped under this gym.'
        : 'Each gym has its own routines, exercises and workout history.';
    const editor = form(
      first ? 'Name your gym' : gym ? 'Edit gym' : 'Add gym',
      (gym?.name ? '' : '<p>' + esc(intro) + '</p>') +
        field('Gym name', 'name', gym?.name || '', { type: 'text' }),
      'Save gym',
      async (fd) => {
        const name = fd.get('name').trim();
        if (!name || name.length > 100) throw Error('Enter a gym name.');
        await save((s) => {
          if (
            s.gyms.some(
              (g) =>
                g.id !== id &&
                g.name.trim().toLowerCase() === name.toLowerCase(),
            )
          )
            throw Error('You already have a gym with this name.');
          if (gym) {
            const current = findGym(s, id);
            if (current.name !== gym.name)
              throw Error('The name changed. Reopen this gym.');
            current.name = name;
          } else {
            if (s.active) throw Error(locked);
            const newGym = makeGym(name, s.gyms);
            s.gyms.push(newGym);
            s.gymId = newGym.id;
          }
          s.needsGymName = false;
        });
        closeAll();
        toast(gym ? 'Gym saved' : 'Switched to ' + name);
      },
    );
    if (first) {
      editor.querySelector('.form-footer [data-do="close"]').textContent =
        'Later';
    } else if (gym) {
      const footer = editor.querySelector('.form-footer');
      footer.insertAdjacentHTML(
        'afterbegin',
        btn(
          'inline',
          'Remove',
          'button remove-action',
          'data-remove-saved aria-label="Remove gym"',
        ),
      );
      footer.querySelector('[data-remove-saved]').onclick = () => remove(gym);
    }
  }

  function picker() {
    const s = state();
    if (!gymOf(s).name) return edit(s.gymId);
    const contents = s.gyms
      .map((gym) => {
        const selected = gym.id === s.gymId;
        const data = 'data-id="' + gym.id + '"';
        return (
          '<div class="gym-row">' +
          btn(
            'gym-switch',
            '<span><strong>' +
              esc(gym.name) +
              '</strong><small>' +
              summary(gym) +
              '</small></span>' +
              (selected ? icon('check', 20) : ''),
            'gym-choice',
            data +
              ' aria-pressed="' +
              selected +
              '"' +
              (s.active && !selected ? ' disabled' : ''),
          ) +
          smallBtn('gym-edit', 'Edit ' + gym.name, 'edit', data) +
          '</div>'
        );
      })
      .join('');
    sheet(
      'My gyms',
      '<div class="gym-list">' +
        contents +
        '</div>' +
        (s.active
          ? '<p class="space-top">' + locked + '</p>'
          : btn(
              'gym-new',
              icon('plus', 18) + 'Add gym',
              'primary full space-top',
            )),
    );
  }

  function promptForGym() {
    if (state().needsGymName && !gymOf(state()).name) edit(state().gymId);
  }
  return { picker, select, edit, promptForGym };
}
