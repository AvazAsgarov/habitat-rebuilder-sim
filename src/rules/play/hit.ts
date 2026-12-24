import type { RobotState } from '../../sim/types';
import { ruleEvent } from '../event';
import { HIT_EQUAL_SHARE, HIT_LOOK_BACK, HIT_PAUSE, HIT_SPEED, PUSH_DISTANCE } from '../limits';
import type { StateView } from '../state-view';
import { closings, opponentOf, pushSpeed, type Closing, type Motion } from './encounter';
import type { PlayRule } from './types';

interface Moment {
  readonly time: number;
  readonly own: Motion;
  readonly theirs: Motion;
}

const motionOf = ({ position, velocity, yawRate }: RobotState): Motion => ({
  position,
  velocity,
  yawRate,
});

/** The fastest the two came towards each other in these moments. */
function impact(
  view: StateView,
  robot: RobotState,
  other: RobotState,
  moments: readonly Moment[],
): Closing {
  return moments
    .flatMap(({ own, theirs }) => closings(view, robot, other, own, theirs))
    .reduce((best, next) => (next.own + next.theirs > best.own + best.theirs ? next : best), {
      own: 0,
      theirs: 0,
    });
}

/**
 * P-HIT: this robot ran into the other one, or both ran into each other, or it pushed the other one
 * away. All of that counts once, until the two have been apart for a clear pause.
 */
export function hitRule(): PlayRule {
  let touched = false;
  /** The crash of this encounter has been judged; a rebound is not another one. */
  let judged = false;
  let charged = false;
  let pushed = 0;
  let lastContact = -Infinity;
  let before: Moment[] = [];

  return (view, robot) => {
    const other = opponentOf(view, robot);
    if (!other) return null;
    const { time } = view.state;
    if (time - lastContact >= HIT_PAUSE) {
      judged = charged = false;
      pushed = 0;
    }
    const starts = view.robotsTouch && !touched;
    touched = view.robotsTouch;
    if (touched) lastContact = time;

    let isMine = false;
    if (starts && !judged) {
      const { own, theirs } = impact(view, robot, other, before);
      judged = own + theirs > HIT_SPEED;
      isMine = judged && own >= HIT_EQUAL_SHARE * theirs;
    }
    pushed += pushSpeed(view, robot, other) * (time - (before.at(-1)?.time ?? time));
    before = before.filter((moment) => time - moment.time < HIT_LOOK_BACK);
    before.push({ time, own: motionOf(robot), theirs: motionOf(other) });

    if (charged || !(isMine || pushed > PUSH_DISTANCE)) return null;
    charged = true;
    return ruleEvent(view, 'P-HIT', robot.team, [], robot.position);
  };
}
