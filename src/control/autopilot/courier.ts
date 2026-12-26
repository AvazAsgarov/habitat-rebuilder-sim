import type { RobotDefinition } from '../../robots/types';
import type { Team } from '../../spec/field';
import { follow, type Leg } from './driving';
import { KeyDriver } from './key-driver';
import type { AutopilotOptions } from './options';
import type { Keys } from './player';

/** Drives what it holds along a way. */
export class Courier extends KeyDriver {
  constructor(
    robot: RobotDefinition,
    team: Team,
    private readonly way: readonly Leg[],
    options: Partial<AutopilotOptions> = {},
  ) {
    super(robot, team, options);
  }

  protected override *play(): Keys {
    yield* follow(this.player, this.way);
  }
}
