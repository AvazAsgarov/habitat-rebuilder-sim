/** Drives what it holds along a way, and aims at each stop as it aims at a piece. */
import type { RobotDefinition } from '../../robots/types';
import type { Team } from '../../spec/field';
import { aimAt } from './carrying';
import { follow, type Leg } from './driving';
import { KeyDriver } from './key-driver';
import type { AutopilotOptions } from './options';
import type { Keys } from './player';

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
    const { player, way } = this;
    yield* follow(
      player,
      way.map((leg) => ({ ...leg, to: aimAt(player, leg.to) })),
    );
  }
}
