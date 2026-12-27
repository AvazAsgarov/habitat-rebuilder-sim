/**
 * The teams that a tournament can bring together. They are invented: each is one robot on one level
 * of the bot, and what is said about it follows from these two.
 */
import { botMeasuredOf } from '../../control/bot/measured';
import type { BotSkill } from '../../control/bot/types';

export interface Rival {
  readonly id: string;
  readonly name: string;
  readonly robotId: string;
  readonly skill: BotSkill;
  /** How it plays, in one or two short sentences. */
  readonly character: string;
}

const rival = (name: string, skill: BotSkill, robotId: string, character: string): Rival => ({
  id: name.toLowerCase(),
  name,
  robotId,
  skill,
  character,
});

export const RIVALS: readonly Rival[] = [
  rival(
    'Birch',
    'rookie',
    'class-bot-plus',
    'One piece a trip, and a long look before every move.',
  ),
  rival('Willow', 'rookie', 'tree-lifter', 'Carries a whole tree at once, but takes its time.'),
  rival('Maple', 'rookie', 'roller-tube', 'Collects three pieces a trip, but takes its time.'),
  rival(
    'Pine',
    'regular',
    'class-bot-plus',
    'One piece a trip. You will meet it in the nursery often.',
  ),
  rival(
    'Cedar',
    'regular',
    'tree-lifter',
    'Stacks its trees in the nursery and brings them over whole.',
  ),
  rival('Cypress', 'regular', 'roller-tube', 'Rolls over three pieces and is gone again.'),
  rival('Acacia', 'champion', 'class-bot-plus', 'One piece a trip, and no second lost on the way.'),
  rival(
    'Oak',
    'champion',
    'tree-lifter',
    'A whole tree on every trip, and no second lost on the way.',
  ),
  rival(
    'Redwood',
    'champion',
    'roller-tube',
    'Three pieces on every trip, and no second lost on the way.',
  ),
];

export const rivalOf = (id: string): Rival | undefined => RIVALS.find((one) => one.id === id);

/** What its driver reaches alone on the field with this robot, as measured. */
export const strengthOf = ({ robotId, skill }: Rival): number =>
  botMeasuredOf(robotId)![skill].points;
