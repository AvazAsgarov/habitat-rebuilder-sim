/**
 * What the display of a match tells somebody who plays for a step of the learning path: what to do
 * now, in one short line with the keys for it. A drill has such a line of its own.
 */
import type { AssistLevel } from '../../control/types';
import type { SessionStatus } from '../../modes/types';
import { isOpenAfter, type Skill } from '../../progress';
import type { TreeStep } from '../../robots/types';
import type { TeamScore } from '../../rules/types';
import type { Vec3 } from '../../shared/math';
import { CONTAINER, CONTAINER_SPOTS, isBeyondBumper, type Team } from '../../spec/field';
import type { EndPenaltyId } from '../../spec/rules';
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

export const DROP_CONE: TreeStep['press'] = ['pickup-cone', 'grip'];

/** The board counts only what cannot be put right. These cost points at the end, if they stay. */
const PUT_RIGHT: Record<EndPenaltyId, string> = {
  'P-WALL': 'A piece touches the wall. Move it away.',
  'P-TREE': 'Two trees touch. Move one away.',
  'P-LOOSE': 'A piece lies loose on your side. Put it away.',
  'P-HELD': 'A piece was still in the hand at 0:00.',
};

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
  const score = status.scores[status.robot.team];
  const trees = score?.trees ?? 0;
  switch (target.kind) {
    case 'cross':
      return crossLine(status, level);
    case 'block':
      return blockLine(status, level);
    case 'trees':
      return say(
        target.trees === 1
          ? 'Build a tree: two blocks and a cone on top.'
          : `Build ${target.trees} trees. You have ${trees}.`,
      );
    case 'clean':
      return cleanLine(score);
    case 'win':
      return say(`Get more points than ${SKILL_NAMES[target.bot]}.`);
    case 'stars':
    case 'tournament':
      return say('');
  }
}

/** The tree is only half of it: the match has to go on to its end without a penalty. */
function cleanLine(score: TeamScore | undefined): GoalLine {
  if (score && score.playPenalties < 0) return newMatch('A penalty.');
  if (!score || score.trees === 0) return say('Build a tree. Get no penalty until 0:00.');
  const { rule } = score.items.find(({ points }) => points < 0) ?? {};
  return say(
    rule ? PUT_RIGHT[rule as EndPenaltyId] : 'Now no penalty, nothing loose or held at 0:00.',
  );
}

/** On the hard level the arm moves by hand and there are no ready positions. */
const by = (text: string, press: TreeStep['press'], level: AssistLevel): GoalLine =>
  level === 'hard'
    ? say(`${text}.`)
    : say(
        `${text}:`,
        press.map((key) => keyFor(key === 'grip' ? key : `pose:${key}`)),
      );

/** The hand is in front. Once it is well past the bumper, the robot is on its way down. */
const isAcross = ({ toolPoint }: SessionStatus['robot']): boolean => isBeyondBumper(toolPoint[2]);

/** The first thing that a new player ever does: any piece will do. */
function crossLine(
  { phase, robot }: Pick<SessionStatus, 'phase' | 'robot'>,
  level: AssistLevel,
): GoalLine {
  if (phase === 'countdown') return say('Carry one piece over the yellow bumper.');
  if (robot.carrying === 0) return by(TAKE_LINE, TAKE_BLOCK, level);
  return say(isAcross(robot) ? 'Take a piece from the other side of the bumper.' : CROSS_LINE);
}

const OPENING = 'Wait. The hand opens.';
const TAKE_LINE = 'Drive to a flat block and take it';
const CROSS_LINE = 'Drive straight over the yellow bumper.';

/** What comes next, one move after the other. */
function blockLine(
  { phase, robot }: Pick<SessionStatus, 'phase' | 'robot'>,
  level: AssistLevel,
): GoalLine {
  const container = `a ${robot.team} container`;
  if (phase === 'countdown') return say(`Bring one block into ${container}.`);
  if (robot.carrying === 0) {
    if (!isInContainer(robot.toolPoint, robot.team)) {
      return by(TAKE_LINE, TAKE_BLOCK, level);
    }
    // Nobody carries a block that stands on the floor, but the hand can still be round it. And it can
    // still lean on an open hand: then it counts as soon as the hand is gone.
    if (robot.gripClosed) return by('Let go', ['grip'], level);
    return robot.isHandOpening ? say(OPENING) : by('Lift the hand', ['carry'], level);
  }
  if (robot.cones === robot.carrying) {
    return isAcross(robot)
      ? say('A block comes first. Take the cone back.')
      : by('A block comes first. Put the cone back', DROP_CONE, level);
  }
  return isAcross(robot)
    ? by(`Drive to ${container} and set it in`, SET_BLOCK, level)
    : say(CROSS_LINE);
}

const isInContainer = ([x, y, z]: Vec3, team: Team): boolean =>
  y < CONTAINER.height &&
  CONTAINER_SPOTS.some(
    (spot) =>
      spot.team === team &&
      Math.abs(x - spot.position[0]) < CONTAINER.topLength / 2 &&
      Math.abs(z - spot.position[2]) < CONTAINER.topWidth / 2,
  );
