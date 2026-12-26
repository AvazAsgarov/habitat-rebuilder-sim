/** People who trust the display. The words of a drill have to be right for them, too. */
import { collect } from '../../control/autopilot/carrying';
import { bringHand, follow } from '../../control/autopilot/driving';
import { Journal } from '../../control/autopilot/journal';
import { KeyDriver } from '../../control/autopilot/key-driver';
import { LEARNER } from '../../control/autopilot/options';
import type { Keys } from '../../control/autopilot/player';
import { wayToSpot } from '../../control/autopilot/route';
import { firstPose, tripsOf } from '../../control/autopilot/trips';
import type { Action, PlayerInput } from '../../control/types';
import { getRobot } from '../../robots';
import { headingOf, wrapAngle, type Vec2 } from '../../shared/math';
import type { WorldState } from '../../sim/types';
import { degrees } from '../../spec/units';
import type { Instruction } from '../drill';
import { rampRunPilot } from '../ramp-run/pilot';
import { TASK } from '../ramp-run/words';
import type { SessionOptions } from '../types';
import type { DrillPilot } from './play-drill';

/**
 * In Precision it drives and aims like the exact driver, but over the container it presses what the
 * display says, and nothing else.
 */
export class Obedient extends KeyDriver {
  /** What the display says now. */
  said: Instruction = { task: '' };

  constructor(
    private readonly options: SessionOptions,
    /** Where it lets the hand hang. */
    private readonly spot: Vec2,
    /** Seconds until it presses what it has read. 0 is the very moment when the display says it. */
    private readonly reaction = 0,
  ) {
    super(getRobot(options.robotId), options.team, { seed: options.seed, pace: options.pace });
  }

  protected override *play(): Keys {
    const { player, spot } = this;
    for (const trip of tripsOf(getRobot(this.options.robotId))) {
      const pose = firstPose(trip.place.press);
      yield* collect(player, new Journal(), trip, [], new Map());
      const route = wayToSpot(player, spot, pose);
      if (route) yield* follow(player, route.legs);
      yield* bringHand(player, spot, player.shape.reach(pose));
      yield* this.obey();
    }
  }

  /** Until the display names no key any more. */
  private *obey(): Keys {
    let done = '';
    while (this.said.keys) {
      const { task, keys } = this.said;
      if (task === done || keys.length === 0) {
        yield* this.player.hold();
        continue;
      }
      done = task;
      yield* this.player.wait(this.reaction);
      for (const key of keys) yield* this.player.press(key);
    }
  }
}

const REACTION = 0.25;
const STRAIGHT = degrees(4);
const [OUT, HOME] = [Math.PI / 2, -Math.PI / 2];

/**
 * In the ramp run it never looks at the lines. It holds the key for what the display said a quarter of
 * a second ago, and steers straight. A learner brings it to the start line.
 */
export class Led implements DrillPilot {
  /** What the display says now. */
  said = '';
  readonly wantsRescue = false;
  private readonly heard: { readonly at: number; readonly task: string }[] = [];
  private readonly loader: DrillPilot;
  private isUnderWay = false;

  constructor(options: SessionOptions) {
    this.loader = rampRunPilot(options, LEARNER);
  }

  next(state: WorldState): PlayerInput {
    const { heard } = this;
    heard.push({ at: state.time, task: this.said });
    while (state.time - heard[0]!.at > REACTION) heard.shift();
    this.isUnderWay ||= heard[0]!.task === TASK.out;
    if (!this.isUnderWay) return this.loader.next(state);
    return { held: new Set(this.keysFor(heard[0]!.task, state)), pressed: new Set() };
  }

  private keysFor(task: string, state: WorldState): Action[] {
    if (task === TASK.turnRound) return ['left'];
    const { rotation, yawRate } = state.robots[0]!;
    const error = wrapAngle((task === TASK.out ? OUT : HOME) - headingOf(rotation) - 0.1 * yawRate);
    if (Math.abs(error) < STRAIGHT) return ['forward'];
    return ['forward', error > 0 ? 'left' : 'right'];
  }
}
