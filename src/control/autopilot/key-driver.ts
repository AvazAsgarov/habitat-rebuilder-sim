import type { RobotDefinition } from '../../robots/types';
import type { RobotCommand, WorldState } from '../../sim/types';
import type { Team } from '../../spec/field';
import type { PlayerInput } from '../types';
import { DEFAULTS, type AutopilotOptions } from './options';
import { Player, type Keys } from './player';

const NOTHING: PlayerInput = { held: new Set(), pressed: new Set() };

/** Plays with the keys that a student has. What it plays is up to `play`. */
export abstract class KeyDriver {
  protected readonly player: Player;
  private readonly run: Keys;

  constructor(robot: RobotDefinition, team: Team, options: Partial<AutopilotOptions>) {
    this.player = new Player(robot, team, { ...DEFAULTS, ...options });
    this.run = this.play();
  }

  /** The keys for the next step. Call it once for every physics step of the match. */
  next(state: WorldState): PlayerInput {
    this.player.see(state);
    const step = this.run.next();
    const keys = step.done ? NOTHING : step.value;
    this.player.send(keys);
    return keys;
  }

  /** What the keys of the last step tell the robot, for a match without a keyboard. */
  get command(): RobotCommand {
    return this.player.command;
  }

  /** True in a step in which the team should lift the stuck robot out. That costs points. */
  get wantsRescue(): boolean {
    return this.player.wantsRescue;
  }

  protected abstract play(): Keys;
}
