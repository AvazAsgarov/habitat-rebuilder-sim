import type { Vec2 } from '../../shared/math';
import { ruleEvent } from '../event';
import { HIT_EQUAL_SHARE, HIT_LOOK_BACK, HIT_PAUSE, HIT_SPEED, PUSH_DISTANCE } from '../limits';
import {
  closing,
  movedBy,
  noEffort,
  noteDrive,
  opponentOf,
  ownMotion,
  type Effort,
  type Motion,
} from './encounter';
import type { PlayRule } from './types';

type Memory = {
  touched: boolean;
  /** The crash of this encounter has been judged; a rebound is not another one. */
  judged: boolean;
  charged: boolean;
  lastContact: number | null;
  /** How far this robot has moved the other one in this encounter, along x and z in metres. */
  pushed: Vec2;
  /** The moments just before now. What moves a parked robot is the other one, so only own motion. */
  before: readonly { readonly time: number; readonly own: Motion; readonly theirs: Motion }[];
  readonly ownEffort: Effort;
  readonly theirEffort: Effort;
};

/**
 * P-HIT: this robot ran into the other one, or both ran into each other, or it pushed the other one
 * away. All of that counts once, until the two have been apart for a clear pause.
 */
export const hitRule: PlayRule<Memory> = {
  start: () => ({
    touched: false,
    judged: false,
    charged: false,
    lastContact: null,
    pushed: [0, 0],
    before: [],
    ownEffort: noEffort(),
    theirEffort: noEffort(),
  }),
  watch(view, robot, memory) {
    const other = opponentOf(view, robot);
    if (!other) return null;
    const { time } = view.state;
    noteDrive(memory.ownEffort, robot, time);
    noteDrive(memory.theirEffort, other, time);
    if (memory.lastContact !== null && time - memory.lastContact >= HIT_PAUSE) {
      memory.judged = memory.charged = false;
      memory.lastContact = null;
      memory.pushed = [0, 0];
    }
    const starts = view.robotsTouch && !memory.touched;
    memory.touched = view.robotsTouch;
    if (view.robotsTouch) memory.lastContact = time;

    let isMine = false;
    if (starts && !memory.judged) {
      const { own, theirs } = memory.before
        .map((moment) => closing(view, robot, other, moment.own, moment.theirs))
        .reduce((best, next) => (next.own + next.theirs > best.own + best.theirs ? next : best), {
          own: 0,
          theirs: 0,
        });
      memory.judged = own + theirs > HIT_SPEED;
      isMine = memory.judged && own >= HIT_EQUAL_SHARE * theirs;
    }

    const step = time - (memory.before.at(-1)?.time ?? time);
    const [x, z] = movedBy(view, memory.ownEffort, other, memory.theirEffort);
    memory.pushed = [memory.pushed[0] + x * step, memory.pushed[1] + z * step];
    memory.before = [
      ...memory.before.filter((moment) => time - moment.time < HIT_LOOK_BACK),
      {
        time,
        own: ownMotion(robot, memory.ownEffort),
        theirs: ownMotion(other, memory.theirEffort),
      },
    ];

    if (memory.charged || !(isMine || Math.hypot(...memory.pushed) > PUSH_DISTANCE)) return null;
    memory.charged = true;
    return ruleEvent(view, 'P-HIT', robot.team, [], robot.position);
  },
};
