import type { RobotState } from '../../sim/types';
import { ruleEvent } from '../event';
import { HIT_EQUAL_SHARE, HIT_PAUSE, HIT_SPEED } from '../limits';
import type { PlayRule } from './types';

/** How fast a robot drives towards another one, in m/s. Negative while it drives away. */
function speedTowards(robot: RobotState, other: RobotState): number {
  // Its team is lifting it: hands move it, not its driver.
  if (robot.rescueIn !== null) return 0;
  const x = other.position[0] - robot.position[0];
  const z = other.position[2] - robot.position[2];
  const distance = Math.hypot(x, z);
  return distance > 0 ? (robot.velocity[0] * x + robot.velocity[2] * z) / distance : 0;
}

/** P-HIT: this robot ran into the other one, or both ran into each other. */
export function hitRule(): PlayRule {
  let touched = false;
  let counted = false;
  let lastContact = -Infinity;
  /** Speeds in the state before this one: on contact, the crash has already changed them. */
  let own = 0;
  let theirs = 0;

  return (view, robot) => {
    const other = view.state.robots.find((candidate) => candidate.team !== robot.team);
    if (!other) return null;
    const { time } = view.state;
    const starts = view.robotsTouch && !touched;
    touched = view.robotsTouch;
    if (time - lastContact >= HIT_PAUSE) counted = false;
    if (touched) lastContact = time;

    const isHit = starts && !counted && own + theirs > HIT_SPEED;
    const isMine = own >= HIT_EQUAL_SHARE * theirs;
    if (isHit) counted = true;
    own = speedTowards(robot, other);
    theirs = speedTowards(other, robot);
    return isHit && isMine ? ruleEvent(view, 'P-HIT', robot.team, [], robot.position) : null;
  };
}
