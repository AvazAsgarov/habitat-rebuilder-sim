/** Who to play against: how well the bot plays, and which robot it drives. */
import type { BotSkill } from '../../control/bot/types';
import type { Settings } from '../../progress/types';
import type { RobotDefinition } from '../../robots/types';
import { choice } from './choice';
import { el } from './dom';

export const SKILL_NAMES: Record<BotSkill, string> = {
  rookie: 'Rookie',
  regular: 'Regular',
  champion: 'Champion',
};

export interface OpponentChoice {
  readonly element: HTMLElement;
  show(settings: Settings): void;
}

export function opponentChoice(
  screen: string,
  robots: readonly RobotDefinition[],
  change: (part: Partial<Settings>) => void,
): OpponentChoice {
  const skill = choice<BotSkill>({
    name: `${screen}-bot-skill`,
    title: 'Bot',
    options: (['rookie', 'regular', 'champion'] as const).map((value) => ({
      value,
      label: SKILL_NAMES[value],
    })),
    onChoose: (botSkill) => change({ botSkill }),
  });
  const robot = el(
    'select',
    {},
    el('option', { value: 'same' }, 'Same as mine'),
    ...robots.map(({ id, name }) => el('option', { value: id }, name)),
  );
  robot.addEventListener('change', () => change({ botRobot: robot.value }));
  return {
    element: el(
      'div',
      { class: 'opponent' },
      skill.element,
      el('label', { class: 'pick' }, el('span', {}, 'Its robot'), robot),
    ),
    show({ botSkill, botRobot }) {
      skill.set(botSkill);
      robot.value = botRobot;
    },
  };
}
