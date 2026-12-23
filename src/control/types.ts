import type { RobotCommand, RobotState } from '../sim/types';

/** How much the robot helps its driver. */
export type AssistLevel = 'easy' | 'medium' | 'hard';

/** What a player can ask for, independent of the key that asks. */
export type Action =
  | 'forward'
  | 'back'
  | 'left'
  | 'right'
  | 'slow'
  | 'grip'
  | 'pose:pickup-block'
  | 'pose:pickup-cone'
  | 'pose:carry'
  | 'pose:place-1'
  | 'pose:place-2'
  | 'pose:place-cone'
  | 'arm-up'
  | 'arm-down'
  | 'wrist-up'
  | 'wrist-down';

export interface PlayerInput {
  /** Actions whose key is down now. */
  readonly held: ReadonlySet<Action>;
  /** Actions whose key went down since the last call. */
  readonly pressed: ReadonlySet<Action>;
}

/** Turns intentions into commands. The keyboard has one, a bot will have another. */
export interface Driver {
  update(input: PlayerInput, robot: RobotState, dt: number): RobotCommand;
}
