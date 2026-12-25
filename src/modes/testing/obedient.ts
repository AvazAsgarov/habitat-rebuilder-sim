/**
 * Somebody who trusts the display. It drives and aims like the exact driver, but over the container it
 * presses what the display says, in the very moment when it says it, and nothing else.
 */
import { collect } from '../../control/autopilot/carrying';
import { bringHand, follow } from '../../control/autopilot/driving';
import { Journal } from '../../control/autopilot/journal';
import { KeyDriver } from '../../control/autopilot/key-driver';
import type { Keys } from '../../control/autopilot/player';
import { wayToSpot } from '../../control/autopilot/route';
import { firstPose, tripsOf } from '../../control/autopilot/trips';
import { getRobot } from '../../robots';
import type { Vec2 } from '../../shared/math';
import type { Instruction } from '../drill';
import type { SessionOptions } from '../types';

export class Obedient extends KeyDriver {
  /** What the display says now. */
  said: Instruction = { task: '' };

  constructor(
    private readonly options: SessionOptions,
    /** Where it lets the hand hang. */
    private readonly spot: Vec2,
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
      if (task === done) yield* this.player.hold();
      else for (const key of keys) yield* this.player.press(key);
      done = task;
    }
  }
}
