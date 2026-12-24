/** The play page: mode, robot and help, then start. */
import type { ModeDefinition } from '../../../modes/types';
import { bestResult } from '../../../progress';
import type { Settings } from '../../../progress/types';
import { formatCount, formatPoints } from '../../logic/format';
import { withHelp } from '../../logic/names';
import { recordAgainst } from '../../logic/record';
import { el } from '../../parts/dom';
import { icon } from '../../parts/icons';
import { opponentChoice, SKILL_NAMES } from '../../parts/opponent-choice';
import { robotCards } from '../../parts/robot-choice';
import { levelChoice } from '../../parts/settings';
import type { UiData } from '../../types';
import { startRow } from './start-row';
import type { HomeState } from './state';

export interface PlayActions {
  change(part: Partial<Settings>): void;
  explainRobots(): void;
  start(): void;
}

export function createPlay({ modes, robots }: UiData, actions: PlayActions) {
  const modeText = el('p', { class: 'choice-note' });
  const modeInputs = modes.map((mode) => {
    const input = el('input', { type: 'radio', name: 'home-mode', value: mode.id });
    input.addEventListener('change', () => actions.change({ modeId: mode.id }));
    return { mode, input };
  });
  const modeChoice = el(
    'fieldset',
    { class: 'choice modes' },
    el('legend', {}, 'Mode'),
    el(
      'div',
      { class: 'choice-row' },
      ...modeInputs.map(({ mode, input }) =>
        el(
          'label',
          { class: 'taped mode' },
          input,
          el('span', {}, el('strong', {}, mode.title), el('small', {}, timeOf(mode))),
        ),
      ),
    ),
    modeText,
  );

  const robotText = el('span', {});
  const cards = robotCards('home-robot', robots, (robotId) => actions.change({ robotId }));
  const explain = el(
    'button',
    { type: 'button', class: 'link-button' },
    'How they work',
    icon('arrowRight'),
  );
  explain.addEventListener('click', () => actions.explainRobots());
  const robotChoice = el(
    'fieldset',
    { class: 'choice robots' },
    el('legend', {}, 'Robot'),
    el('div', { class: 'choice-row' }, ...cards.cards),
    el('p', { class: 'choice-note robot-note' }, icon('plus'), robotText, explain),
  );

  const opponent = opponentChoice('home', robots, actions.change);
  const level = levelChoice('home', actions.change);
  const start = startRow(() => actions.start());

  return {
    element: el(
      'div',
      { class: 'page-body' },
      el('div', { class: 'scroll' }, modeChoice, opponent.element, robotChoice, level.element),
      start.element,
    ),
    show({ settings, robot, mode, results }: HomeState) {
      for (const entry of modeInputs) entry.input.checked = entry.mode === mode;
      modeText.textContent = mode.summary;
      opponent.element.hidden = !mode.opponent;
      opponent.show(settings);
      cards.set(robot.id);
      robotText.textContent = robot.strengths[0] ?? robot.summary;
      level.show(settings.level, robot);
      if (mode.opponent) {
        const name = SKILL_NAMES[settings.botSkill];
        const { played, won } = recordAgainst(results, settings.botSkill);
        if (played === 0) start.show(null, `No match yet against the ${name} bot`);
        else start.show(`${won} of ${played} won`, `against the ${name} bot`);
        return;
      }
      const best = bestResult(results, { ...settings, modeId: mode.id });
      const contest = `in ${mode.title} with ${robot.name}`;
      start.show(
        best ? formatPoints(best.total) : null,
        best
          ? `Your best ${contest}`
          : `No result yet ${contest} at ${settings.treeValue} points a tree`,
        best ? withHelp(best.level) : '',
      );
    },
    focus() {
      modeInputs.find(({ input }) => input.checked)?.input.focus({ preventScroll: true });
    },
  };
}

const timeOf = ({ seconds }: ModeDefinition): string =>
  seconds === null
    ? 'No clock'
    : seconds % 60
      ? formatCount(seconds, 'second')
      : formatCount(seconds / 60, 'minute');
