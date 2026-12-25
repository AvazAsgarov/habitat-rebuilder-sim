import type { RobotDefinition } from '../../robots/types';
import type { Team } from '../../spec/field';
import { collect } from './carrying';
import { follow, type Leg } from './driving';
import { pressAll } from './hand';
import { Journal } from './journal';
import { KeyDriver } from './key-driver';
import type { AutopilotOptions } from './options';
import type { Keys } from './player';
import { tripsOf } from './trips';

/** Takes the load of a robot's first trip and drives it along a way. */
export class Courier extends KeyDriver {
  readonly journal = new Journal();

  constructor(
    private readonly robot: RobotDefinition,
    team: Team,
    private readonly way: readonly Leg[],
    options: Partial<AutopilotOptions> = {},
  ) {
    super(robot, team, options);
  }

  protected override *play(): Keys {
    const { player } = this;
    yield* pressAll(player, ['carry']);
    yield* collect(player, this.journal, tripsOf(this.robot)[0]!, [], new Map());
    yield* follow(player, this.way);
  }
}
