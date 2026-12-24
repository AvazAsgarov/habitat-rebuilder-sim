/** The title screen: what to play, with how much help, and one button that starts it. */
import type { AssistLevel } from '../../../control/types';
import { bestResult, paceOf } from '../../../progress';
import type { Settings } from '../../../progress/types';
import { formatPoints } from '../../logic/format';
import { LEVEL_NAMES, PACE_NAMES, speedName, withBreakdowns } from '../../logic/names';
import { recordAgainst } from '../../logic/record';
import { choice } from '../../parts/choice';
import { el } from '../../parts/dom';
import { createFullScreenButton } from '../../parts/full-screen';
import { opponentChoice } from '../../parts/opponent-choice';
import { fieldEdge, mainButton } from '../../parts/sheet';
import type { UiData } from '../../types';
import type { HomeState } from './state';

export interface FrontActions {
  change(part: Partial<Settings>): void;
  start(): void;
}

/** `pages` are the buttons that lead to everything else. */
export function createFront(
  { modes, robots }: UiData,
  actions: FrontActions,
  pages: readonly HTMLElement[],
) {
  const modeInputs = modes.map((mode) => {
    const input = el('input', {
      type: 'radio',
      name: 'home-mode',
      value: mode.id,
      'aria-description': mode.summary,
    });
    input.addEventListener('change', () => actions.change({ modeId: mode.id }));
    return { mode, input };
  });
  const summary = el('p', { class: 'mode-summary', 'aria-hidden': 'true' });
  const modeChoice = el(
    'fieldset',
    { class: 'modes' },
    el('legend', { class: 'only-spoken' }, 'Mode'),
    ...modeInputs.map(({ mode, input }) =>
      el('label', { class: 'taped mode' }, input, el('span', {}, mode.title)),
    ),
  );
  const opponent = opponentChoice('home', robots, actions.change);
  const level = choice<AssistLevel>({
    name: 'home-level',
    title: 'Help',
    options: [
      { value: 'easy', label: LEVEL_NAMES.easy, note: 'Drives straight, shows where to grip.' },
      { value: 'medium', label: LEVEL_NAMES.medium, note: 'Shows where to grip.' },
      { value: 'hard', label: LEVEL_NAMES.hard, note: 'You move the arm yourself.' },
    ],
    onChoose: (chosen) => actions.change({ level: chosen }),
  });
  const start = mainButton('Start');
  start.addEventListener('click', () => actions.start());
  const best = el('p', { class: 'best' });
  const speed = el('p', { class: 'speed' });

  return {
    element: el(
      'section',
      { class: 'front', 'aria-label': 'Play' },
      el('h1', {}, 'Habitat Rebuilder ', el('span', {}, 'Simulator')),
      el(
        'div',
        { class: 'choices' },
        modeChoice,
        summary,
        el('div', { class: 'conditions in-rows' }, opponent.element, level.element),
      ),
      el('div', { class: 'go' }, best, speed, start),
      el('nav', { class: 'pages-nav', 'aria-label': 'More' }, ...pages, createFullScreenButton()),
      el('footer', {}, 'Unofficial. Not affiliated with GENIUS Olympiad.'),
      fieldEdge(),
    ),
    show({ settings, robot, mode, results }: HomeState) {
      for (const entry of modeInputs) entry.input.checked = entry.mode === mode;
      summary.textContent = mode.summary;
      opponent.element.hidden = !mode.opponent;
      opponent.show(settings);
      level.set(settings.level);
      speed.textContent = `${PACE_NAMES[paceOf(settings)]} speed${withBreakdowns(settings.breakdowns)}`;
      if (mode.opponent) {
        const { played, won } = recordAgainst(results, settings.botSkill);
        best.textContent = played === 0 ? '' : `Won ${won} of ${played}`;
        return;
      }
      // The best of a drill is not a number of points.
      const record = mode.drill
        ? null
        : bestResult(results, { ...settings, robotId: robot.id, modeId: mode.id });
      best.textContent = record
        ? `Best ${formatPoints(record.total)} (${LEVEL_NAMES[record.level]}, ${speedName(record.pace)})`
        : '';
    },
    focus: () => start.focus({ preventScroll: true }),
  };
}
