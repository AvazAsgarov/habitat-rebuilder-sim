/** Who to play against: how well the bot plays, and which robot it drives. */
import type { BotSkill } from '../../control/bot/types';
import type { Settings } from '../../progress/types';
import type { RobotDefinition } from '../../robots/types';
import { SKILL_NAMES } from '../logic/names';
import { choice, type Choice } from './choice';
import { createStepper, type Stepper } from './stepper';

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

export const botRobotChoice = (robots: readonly RobotDefinition[], change: Change): Stepper =>
  createStepper({
    title: 'Its robot',
    thing: 'robot of the bot',
    names: [{ id: 'same', name: 'Same as mine' }, ...robots],
    onChoose: (botRobot) => change({ botRobot }),
    inTabOrder: true,
  });
