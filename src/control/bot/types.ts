/** What a bot is told before a match, and what it decides in every step. */
import type { RobotCommand, WorldState } from '../../sim/types';
import type { Team } from '../../spec/field';
import type { RuleId } from '../../spec/rules';
import type { Pace } from '../types';
import type { BuildingPlan } from './building-plan';

/** How well a bot plays. It differs in aim, reaction, speed and care, never in physics or points. */
export type BotSkill = 'rookie' | 'regular' | 'champion';

export interface BotOptions {
  readonly team: Team;
  readonly robotId: string;
  readonly skill: BotSkill;
  readonly seed: number;
  /** The robot speed. Missing: the one of its level. */
  readonly pace?: Pace;
  /** The order in which it builds. Missing: whatever earns the most in its eyes. */
  readonly plan?: BuildingPlan;
  /**
   * It breaks these rules on purpose, one after the other, for a match that a student judges.
   * Missing: it plays as well as it can.
   */
  readonly careless?: readonly RuleId[];
}

/** Why it has not moved for some seconds: it cannot get away, or it has nothing left to do. */
export type Standstill = 'waits for rescue' | 'stuck' | 'finished';

export interface BotOrder {
  readonly command: RobotCommand;
  /** It is stuck and asks its team to lift it free. That costs the real penalty. */
  readonly rescue: boolean;
  /** Null as long as nobody has to wonder. A person who drives has no such reason. */
  readonly standstill?: Standstill | null;
}

/** Drives one robot by itself. It sees the same world as a player and has the same commands. */
export interface Bot {
  /** Call once for every physics step. */
  update(state: WorldState, dt: number): BotOrder;
}
