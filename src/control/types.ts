/** What a player can ask a robot for, and how much help and speed there is to choose. */
import type { RobotCommand, RobotState } from '../sim/types';

/** How much the robot helps its driver. */
export type AssistLevel = 'easy' | 'medium' | 'hard';

/** How fast the robot's program lets it go. The motors are the same at every pace. */
export type Pace = 'calm' | 'normal' | 'full';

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
  | 'tool-up'
  | 'tool-down'
  /** Only of two people, who have to hold it. One player asks the page for it, with one press. */
  | 'rescue';

export interface PlayerInput {
  /** Actions whose key is down now. */
  readonly held: ReadonlySet<Action>;
  /** Actions whose key went down since the last call. */
  readonly pressed: ReadonlySet<Action>;
}

/** Makes a command for the robot out of what the player asks for, in every step. */
export interface Driver {
  update(input: PlayerInput, robot: RobotState, dt: number): RobotCommand;
}
