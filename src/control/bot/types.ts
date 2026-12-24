import type { RobotCommand, WorldState } from '../../sim/types';
import type { Team } from '../../spec/field';

/** How well a bot plays. It differs in aim, reaction, speed and care, never in physics or points. */
export type BotSkill = 'rookie' | 'regular' | 'champion';

export interface BotOptions {
  readonly team: Team;
  readonly robotId: string;
  readonly skill: BotSkill;
  readonly seed: number;
}

export interface BotOrder {
  readonly command: RobotCommand;
  /** It is stuck and asks its team to lift it free. That costs the real penalty. */
  readonly rescue: boolean;
}

/** Drives one robot by itself. It sees the same world as a player and has the same commands. */
export interface Bot {
  /** Call once for every physics step. */
  update(state: WorldState, dt: number): BotOrder;
}
