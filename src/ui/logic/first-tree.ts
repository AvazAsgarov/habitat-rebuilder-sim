/**
 * Leads a new player through the first tree, one move after the other. Robots build in different
 * orders, and nobody keeps to a plan: so every line follows from what stands in the containers and
 * what is in the hand right now.
 */
import { canAdd, canTopOut, setDownOn, takeWith, type Stack } from '../../control/bot/stacks';
import type { AssistLevel } from '../../control/types';
import type { RobotStatus } from '../../modes/types';
import type { RobotDefinition } from '../../robots/types';
import {
  by,
  CROSS,
  DROP_BLOCK,
  DROP_CONE,
  driveWith,
  fetch,
  isAcross,
  leaveContainer,
  openAgain,
  say,
  TAKE_BLOCK,
  takeStray,
  type Move,
} from './move';

export function treeMove(
  robot: RobotStatus,
  definition: RobotDefinition,
  level: AssistLevel,
): Move {
  const { ready, blocks } = robot.building;
  // Its hand may be round them already, but they still stand there.
  if (ready > 0 && ready < definition.capacity) {
    if (robot.isHandShut) return openAgain(robot, 'block', level);
    const pieces = ready === 1 ? 'both pieces' : 'all three pieces';
    const text = isAcross(robot) ? `Go back for ${pieces}` : `Take ${pieces} together`;
    return { ...by(text, TAKE_BLOCK, level), takes: 'block' };
  }
  if (robot.carrying === 0) return emptyHanded(robot, definition, level);
  const load = { blocks: robot.carrying - robot.cones, cones: robot.cones };
  const place = placeFor(load, blocks, definition);
  if (isAcross(robot)) {
    if (place !== null) return driveWith(setDown(load, place, robot, level), robot, level);
    const why = load.blocks === 0 ? 'Two blocks go under a cone' : 'One more block goes under it';
    return driveWith(say(`${why}. Take it back.`), robot, level);
  }
  // A robot that cannot reach the top of two blocks has to begin with the cone.
  if (load.cones === 0 && !canTopOut(definition)) {
    return by('Begin with a cone. Put the block down', DROP_BLOCK, level);
  }
  if (place !== null) return driveWith(CROSS, robot, level);
  const stack = stackOf(load);
  if (!canAdd(stack, 'block', definition.capacity)) {
    return by('Two blocks go under a cone. Put it back', DROP_CONE, level);
  }
  const { text, press } = takeWith(definition, stack, 'block');
  return { ...by(text, press, level), takes: 'block' };
}

/** What the hand holds. */
interface Load {
  readonly blocks: number;
  readonly cones: number;
}

const stackOf = ({ blocks, cones }: Load): Stack => [
  ...Array.from({ length: blocks }, () => 'block' as const),
  ...Array.from({ length: cones }, () => 'cone' as const),
];

/**
 * On how many blocks in a container this load can go. Null when no tree comes of it there: under a
 * cone there have to be two.
 */
function placeFor({ blocks, cones }: Load, waiting: number, robot: RobotDefinition): number | null {
  if (cones === 0) return canTopOut(robot) && waiting + blocks <= 2 ? waiting : 0;
  if (cones > 1) return null;
  if (blocks === 2) return 0;
  return waiting + blocks === 2 && (waiting < 2 || canTopOut(robot)) ? waiting : null;
}

function setDown(
  load: Load,
  on: number,
  { team, building }: RobotStatus,
  level: AssistLevel,
): Move {
  const what = load.blocks + load.cones > 1 ? 'both' : 'it';
  const text = [
    building.blocks === 0
      ? `Drive to a ${team} container and set it in`
      : 'Set it into an empty container',
    `Set ${what} on the block in the container`,
    'Set it on top of the two blocks',
  ][on]!;
  return by(text, setDownOn(on), level);
}

function emptyHanded(robot: RobotStatus, definition: RobotDefinition, level: AssistLevel): Move {
  const waits = robot.building.blocks;
  const needsCone = waits === 2 && canTopOut(definition);
  const [first] = definition.recipe;
  const kind = needsCone || first!.over === 'cone' ? 'cone' : 'block';
  return (
    leaveContainer(robot, level) ??
    (robot.isHandShut ? openAgain(robot, kind, level) : null) ??
    // A block is good for every container.
    takeStray(robot, (loose) => loose === 'block' || needsCone, level) ??
    fetch(
      kind === 'cone' ? 'a cone' : waits === 1 ? 'a second block' : 'a flat block',
      kind,
      robot,
      level,
    )
  );
}
