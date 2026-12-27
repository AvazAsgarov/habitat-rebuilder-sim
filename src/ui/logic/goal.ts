/**
 * What the display of a match tells somebody who plays for a step of the learning path. The first
 * three steps lead by the hand: first the whole goal, then one move after the other, with the keys for
 * it. A later step only says its goal, and a drill has a line of its own.
 */
import type { AssistLevel } from '../../control/types';
import type { RobotStatus, SessionStatus } from '../../modes/types';
import { isOpenAfter, type Skill } from '../../progress';
import type { RobotDefinition } from '../../robots/types';
import type { TeamScore } from '../../rules/types';
import type { Team } from '../../spec/field';
import type { EndPenaltyId } from '../../spec/rules';
import { treeMove } from './first-tree';
import { pageKey } from './key-names';
import {
  by,
  CROSS,
  DROP_CONE,
  driveWith,
  fetch,
  isAcross,
  leaveContainer,
  openAgain,
  say,
  SET_BLOCK,
  TAKE_BLOCK,
  takeStray,
  type GoalLine,
  type Move,
} from './move';
import { SKILL_NAMES } from './names';

/** The board counts only what cannot be put right. These cost points at the end, if they stay. */
const PUT_RIGHT: Record<EndPenaltyId, string> = {
  'P-WALL': 'A piece touches the wall. Move it away.',
  'P-TREE': 'Two trees touch. Move one away.',
  'P-LOOSE': 'A piece lies loose on your side. Put it away.',
  'P-HELD': 'A piece was still in the hand at 0:00.',
};

/** What this match cannot do any more, a new one can. */
const newMatch = (why: string): GoalLine =>
  say(`${why} This step needs a new match:`, [pageKey('pause')]);

/** What a step that leads by the hand is about, before its first move. */
export function goalOf({ target }: Skill, team: Team): GoalLine | null {
  switch (target.kind) {
    case 'cross':
      return say('Carry one piece over the yellow bumper.');
    case 'block':
      return say(`Bring one block into a ${team} container.`);
    case 'trees':
      return target.trees === 1 ? say('Build a tree: two blocks and a cone on top.') : null;
    default:
      return null;
  }
}

/** What to do now. */
export function goalLine(
  skill: Skill,
  status: Pick<SessionStatus, 'phase' | 'robot' | 'scores' | 'rewinds'>,
  definition: RobotDefinition,
  level: AssistLevel,
): Move {
  const { target } = skill;
  const { robot, scores } = status;
  if (!isOpenAfter(skill, status.rewinds)) return newMatch('You went back.');
  const goal = goalOf(skill, robot.team);
  if (goal && status.phase === 'countdown') return goal;
  const score = scores[robot.team];
  switch (target.kind) {
    case 'cross':
      return crossMove(robot, level);
    case 'block':
      return blockMove(robot, level);
    case 'trees':
      return target.trees === 1
        ? treeMove(robot, definition, level)
        : say(`Build ${target.trees} trees. You have ${score?.trees ?? 0}.`);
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

const FLAT_BLOCK = 'a flat block';

/** The first thing that a new player ever does: any piece will do. */
function crossMove(robot: RobotStatus, level: AssistLevel): Move {
  if (robot.carrying > 0) {
    // It had fallen out on the way, or has ridden along: only a drive with it in the hand counts.
    const again = say('Take it back, then carry it over again.');
    return driveWith(isAcross(robot) ? again : CROSS, robot, level);
  }
  if (robot.isHandShut) return openAgain(robot, 'block', level);
  // Whoever drives over with an empty hand has learned to drive, and sees that this is not all.
  return isAcross(robot)
    ? { ...by('Now with a piece. Go back for a block', TAKE_BLOCK, level), takes: 'block' }
    : fetch(FLAT_BLOCK, 'block', robot, level);
}

/** What comes next, one move after the other. */
function blockMove(robot: RobotStatus, level: AssistLevel): Move {
  if (robot.carrying === 0) {
    return (
      leaveContainer(robot, level) ??
      (robot.isHandShut ? openAgain(robot, 'block', level) : null) ??
      takeStray(robot, (kind) => kind === 'block', level) ??
      fetch(FLAT_BLOCK, 'block', robot, level)
    );
  }
  if (robot.cones === robot.carrying) {
    return isAcross(robot)
      ? driveWith(say('A block comes first. Take the cone back.'), robot, level)
      : by('A block comes first. Put the cone back', DROP_CONE, level);
  }
  const set = by(`Drive to a ${robot.team} container and set it in`, SET_BLOCK, level);
  return driveWith(isAcross(robot) ? set : CROSS, robot, level);
}
