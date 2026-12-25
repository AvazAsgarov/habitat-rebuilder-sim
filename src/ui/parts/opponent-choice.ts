/** Who to play against: how well the bot plays, and which robot it drives. */
import type { BotSkill } from '../../control/bot/types';
import type { Settings } from '../../progress/types';
import type { RobotDefinition } from '../../robots/types';
import { SKILL_NAMES } from '../logic/names';
import { choice, type Choice } from './choice';
import { el } from './dom';

export { SKILL_NAMES };

type Change = (part: Partial<Settings>) => void;

export const skillChoice = (screen: string, change: Change): Choice<BotSkill> =>
  choice({
    name: `${screen}-bot-skill`,
    title: 'Bot',
    options: (['rookie', 'regular', 'champion'] as const).map((value) => ({
      value,
      label: SKILL_NAMES[value],
    })),
    onChoose: (botSkill) => change({ botSkill }),
  });

export function botRobotChoice(robots: readonly RobotDefinition[], change: Change) {
  const robot = el(
    'select',
    {},
    el('option', { value: 'same' }, 'Same as mine'),
    ...robots.map(({ id, name }) => el('option', { value: id }, name)),
  );
  robot.addEventListener('change', () => change({ botRobot: robot.value }));
  return {
    element: el('label', { class: 'pick' }, el('span', {}, 'Robot of the bot'), robot),
    set(botRobot: Settings['botRobot']): void {
      robot.value = botRobot;
    },
  };
}
