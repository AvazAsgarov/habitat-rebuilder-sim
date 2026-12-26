/** The one line below the scoreboard: a warning first, then what to do now. */
import { BUMPER_HINT } from '../../control/bumper-hint';
import { needsRepair } from '../../control/repair';
import type { SessionStatus } from '../../modes/types';
import type { Call, Job } from './calls';
import { damageNow, type Driving } from './damage';
import type { GoalLine } from './goal';
import type { KeySigns } from './key-names';
import { isOver } from './phase';
import { coneHint, handHint, holdHint, rescueHint } from './warnings';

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
  if (isOver(status)) return line(drill?.task ?? 'Robots off. The pieces come to rest.');
  if (robot.rescueIn !== null) {
    const help = damage?.broken.length ? 'Repair' : 'Rescue';
    return line(`${help}: your robot drives again in ${Math.ceil(robot.rescueIn)}`);
  }
  if (robot.isRescueAsked) return line(rescueHint(driving.isRescueFree));
  // A drill is short, and its next move matters more than a hit without harm. The result counts those.
  const isHarmless = !damage || damage.broken.length === 0;
  const hits = drill && isHarmless ? '' : damageNow(damage, driving, keys);
  // Hints for getting free come first, as long as the robot can still build.
  if (damage && needsRepair(damage.broken)) return line(hits);
  if (robot.isHandAtBumper) return move(handHint(driving.level, keys));
  if (robot.isStuckOnBumper) return drive(BUMPER_HINT);
  if (robot.wayFree) return drive(holdHint(robot.wayFree, keys));
  return robot.wayOffCone
    ? drive(coneHint(robot.wayOffCone, drill !== undefined, keys, driving.isRescueFree))
    : line(hits);
}
