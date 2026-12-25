/**
 * What the display of a match tells somebody who plays for a step of the learning path: what to do
 * now, in one short line with the keys for it. A drill has such a line of its own.
 */
import type { AssistLevel } from '../../control/types';
import type { SessionStatus } from '../../modes/types';
import { isOpenAfter, type Skill } from '../../progress';
import type { TreeStep } from '../../robots/types';
import type { Vec3 } from '../../shared/math';
import { BUMPER, CONTAINER, CONTAINER_SPOTS, type Team } from '../../spec/field';
import { keyFor, pageKey } from './key-names';
import { SKILL_NAMES } from './names';

export interface GoalLine {
  readonly text: string;
  /** To press one after the other. */
  readonly keys: readonly string[];
}

/** One block alone, with every robot. Whoever builds whole trees follows the recipe of the robot. */
export const TAKE_BLOCK: TreeStep['press'] = ['pickup-block', 'grip', 'carry'];
export const SET_BLOCK: TreeStep['press'] = ['place-1', 'grip', 'carry'];

const say = (text: string, keys: readonly string[] = []): GoalLine => ({ text, keys });

/** What this match cannot do any more, a new one can. */
const newMatch = (why: string): GoalLine =>
  say(`${why} This step needs a new match:`, [pageKey('pause')]);

export function goalLine(
  skill: Skill,
  status: Pick<SessionStatus, 'phase' | 'robot' | 'scores' | 'rewinds'>,
  level: AssistLevel,
): GoalLine {
  const { target } = skill;
  if (!isOpenAfter(skill, status.rewinds)) return newMatch('You went back.');
  const { trees = 0, playPenalties = 0 } = status.scores[status.robot.team] ?? {};
  switch (target.kind) {
    case 'block':
      return blockLine(status, level);
    case 'trees':
      return say(
        target.trees === 1
          ? 'Build a tree: two blocks and a cone on top.'
          : `Build ${target.trees} trees. You have ${trees}.`,
      );
    case 'clean':
      return playPenalties < 0 ? newMatch('A penalty.') : say('Build a tree and get no penalty.');
    case 'win':
      return say(`Get more points than ${SKILL_NAMES[target.bot]}.`);
    case 'stars':
      return say('');
  }
}

/** The first thing that a new player ever does, one move after the other. */
function blockLine(
  { phase, robot }: Pick<SessionStatus, 'phase' | 'robot'>,
  level: AssistLevel,
): GoalLine {
  const container = `a ${robot.team} container`;
  if (phase === 'countdown') return say(`Bring one block into ${container}.`);
  // On the hard level the arm moves by hand and there are no ready positions.
  const by = (text: string, press: TreeStep['press']): GoalLine =>
    level === 'hard'
      ? say(`${text}.`)
      : say(
          `${text}:`,
          press.map((key) => keyFor(key === 'grip' ? key : `pose:${key}`)),
        );
  if (robot.carrying === 0) {
    if (!isInContainer(robot.toolPoint, robot.team)) {
      return by('Drive to a flat block and take it', TAKE_BLOCK);
    }
    // Nobody carries a block that stands on the floor, but the hand can still be round it. And it can
    // still lean on an open hand: then it counts as soon as the hand is gone.
    return robot.gripClosed
      ? by('Let go and lift the hand', ['grip', 'carry'])
      : by('Lift the hand', ['carry']);
  }
  // The hand is in front. Once it is well past the bumper, the robot is on its way down.
  const isAcross = robot.toolPoint[2] < BUMPER.centerZ - BUMPER.width;
  return isAcross
    ? by(`Drive to ${container} and set it in`, SET_BLOCK)
    : say('Drive straight over the yellow bumper.');
}

const isInContainer = ([x, y, z]: Vec3, team: Team): boolean =>
  y < CONTAINER.height &&
  CONTAINER_SPOTS.some(
    (spot) =>
      spot.team === team &&
      Math.abs(x - spot.position[0]) < CONTAINER.topLength / 2 &&
      Math.abs(z - spot.position[2]) < CONTAINER.topWidth / 2,
  );
