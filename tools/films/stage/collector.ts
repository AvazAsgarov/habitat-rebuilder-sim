/** A player who collects first and wants to build later: one block after the other onto the mat. */
import type { Accuracy } from '../../../src/control/autopilot';
import { collect, deliver } from '../../../src/control/autopilot/carrying';
import { pressAll } from '../../../src/control/autopilot/hand';
import { Journal } from '../../../src/control/autopilot/journal';
import { KeyDriver } from '../../../src/control/autopilot/key-driver';
import type { Keys } from '../../../src/control/autopilot/player';
import { tripsOf } from '../../../src/control/autopilot/trips';
import type { RobotDefinition } from '../../../src/robots/types';
import type { Vec2 } from '../../../src/shared/math';

/** So often it would have to miss a piece before it lets that one lie. */
const NEVER_AGAIN = 99;

export class Collector extends KeyDriver {
  constructor(
    robot: RobotDefinition,
    options: Accuracy & { readonly seed: number },
    private readonly spots: readonly Vec2[],
  ) {
    super(robot, 'blue', options);
  }

  protected override *play(): Keys {
    const { player } = this;
    const journal = new Journal();
    const [trip] = tripsOf(player.robot);
    const known = new Map<number, number>();
    yield* pressAll(player, ['carry']);
    for (const spot of this.spots) {
      const load = yield* collect(player, journal, trip!, [], known);
      yield* deliver(player, journal, trip!, load, spot);
      // Otherwise it would take this one again, because it is the nearest.
      for (const id of load) known.set(id, NEVER_AGAIN);
    }
  }
}
