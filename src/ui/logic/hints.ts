/** The one line below the scoreboard: a warning first, then what to do now. */
import { needsRepair } from '../../control/repair';
import { needsSlowKey } from '../../control/slow-bumper';
import type { SessionStatus } from '../../modes/types';
import type { RobotDefinition } from '../../robots/types';
import { BUMPER } from '../../spec/field';
import type { Call, Job } from './crew-calls';
import { damageNow, pullNow, type Driving } from './damage';
import type { GoalLine } from './goal';
import { inWords, type KeySigns } from './key-names';
import { isOver } from './phase';
import { coneHint, containerHint, fallenHint, handHint, holdHint, rescueHint } from './warnings';

export interface Hint extends GoalLine {
  /** Whose hands can do something about it, when two people share the robot. */
  readonly to?: Job;
  /** Something for one of the two to say. */
  readonly call?: Call;
}

export const NO_HINT: Hint = { text: '', keys: [] };

const line = (text: string): Hint => ({ text, keys: [] });
/** Only the one at the wheels can do that. */
const drive = (text: string): Hint => ({ text, keys: [], to: 'driver' });
/** Only the one at the hand can do that. */
const move = (text: string): Hint => ({ text, keys: [], to: 'operator' });

/** What stands above every plan. Empty when all is well. */
export function warningNow(status: SessionStatus, driving: Driving, keys: KeySigns): Hint {
  const { robot, drill } = status;
  const damage = status.damage?.[robot.team];
  // The task of a drill that is over says why.
  if (isOver(status)) return line(drill?.task || 'Robots off. The pieces come to rest.');
  if (robot.rescueIn !== null) {
    const help = damage?.broken.length ? 'Repair' : 'Rescue';
    return line(`${help}: your robot drives again in ${Math.ceil(robot.rescueIn)}`);
  }
  if (robot.isRescueAsked) return line(rescueHint(driving.isRescueFree));
  // A rescue also repairs, and on its back the robot has no other use for a hint.
  if (robot.hasFallen) return drive(fallenHint(driving, drill !== undefined, keys));
  // A drill is short, and its next move matters more than a hit without harm. The result counts those.
  const isHarmless = !damage || damage.broken.length === 0;
  const hits = drill && isHarmless ? '' : damageNow(damage, driving, keys);
  // Hints for getting free come first, as long as the robot can still build.
  if (damage && needsRepair(damage.broken)) return line(hits);
  if (robot.isHandAtBumper) return move(handHint(driving.level, keys));
  if (robot.isHandInContainer) return move(containerHint(driving.level, keys));
  if (robot.isStuckOnBumper) return drive('Turn to face across the bumper. Then drive.');
  if (robot.wayFree) return drive(holdHint(robot.wayFree, keys));
  return robot.wayOffCone
    ? drive(coneHint(robot.wayOffCone, drill !== undefined, keys, driving.isRescueFree))
    : line(hits);
}

/** With the hand so far behind the bumper, in metres, the back wheels have left it, too. */
const IS_OVER = 0.6;

/** Holds a whole tree that can tip out on the bumper. Not a warning: it comes on every such trip. */
export function treeHint(
  { robot: { carrying, toolPoint } }: Pick<SessionStatus, 'robot'>,
  robot: RobotDefinition,
  { pace }: Pick<Driving, 'pace'>,
  keys: KeySigns,
): Hint {
  const isBefore = toolPoint[2] > BUMPER.centerZ - IS_OVER;
  return isBefore && needsSlowKey(robot, carrying, pace)
    ? drive(`Hold ${inWords(keys.of('slow'))} over the bumper, or the tree can fall out.`)
    : NO_HINT;
}

/** All that one robot asks for. What the player plans to do comes from somewhere else. */
export function hintsNow(
  status: SessionStatus,
  robot: RobotDefinition,
  by: Pick<Driving, 'level' | 'pace'>,
  keys: KeySigns,
): Readonly<Record<'warning' | 'tree' | 'pull', Hint>> {
  const { drill, remaining, damage } = status;
  // In a drill a rescue ends the run, wherever it is.
  const isRescueFree = !drill && status.robot.isRescueFree;
  const driving = { ...by, remaining, isRescueFree };
  return {
    warning: warningNow(status, driving, keys),
    tree: treeHint(status, robot, driving, keys),
    pull: line(pullNow(damage?.[status.robot.team], driving, keys)),
  };
}

/** The first one that has something to say. */
export const firstOf = (...hints: readonly Hint[]): Hint =>
  hints.find(({ text }) => text !== '') ?? NO_HINT;
