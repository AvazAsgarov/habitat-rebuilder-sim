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
    title: 'Opponent',
    options: [
      {
        value: 'rookie',
        label: SKILL_NAMES.rookie,
        note: 'Drives slowly, stops to think, and its aim is a little off.',
      },
      {
        value: 'regular',
        label: SKILL_NAMES.regular,
        note: 'Drives faster and thinks only briefly. Its aim is not perfect yet.',
      },
      {
        value: 'champion',
        label: SKILL_NAMES.champion,
        note: 'Drives as fast as it can, never stops to think, and aims exactly.',
      },
    ],
    onChoose: (botSkill) => change({ botSkill }),
  });
  const robot = choice<Settings['botRobot']>({
    name: `${screen}-bot-robot`,
    title: 'Its robot',
    options: [
      { value: 'same', label: 'Same as mine' },
      ...robots.map(({ id, name }) => ({ value: id, label: name })),
    ],
    onChoose: (botRobot) => change({ botRobot }),
  });
  return {
    element: el('div', { class: 'opponent' }, skill.element, robot.element),
    show({ botSkill, botRobot }) {
      skill.set(botSkill);
      robot.set(botRobot);
    },
  };
}
