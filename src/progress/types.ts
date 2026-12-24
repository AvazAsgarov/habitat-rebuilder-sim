import type { BotSkill } from '../control/bot/types';
import type { AssistLevel, Pace } from '../control/types';
import type { TreeValue } from '../spec/rules';

export type Quality = 'auto' | 'high' | 'balanced' | 'fast';
export type PieceLook = 'white' | 'colour';
export type CameraMode = 'driver' | 'chase' | 'top' | 'claw';

export interface Settings {
  readonly level: AssistLevel;
  readonly pace: Pace;
  readonly treeValue: TreeValue;
  readonly quality: Quality;
  readonly pieceLook: PieceLook;
  readonly camera: CameraMode;
  readonly robotId: string;
  readonly botSkill: BotSkill;
  /** The bot drives the same robot as the player, or this one. */
  readonly botRobot: 'same' | (string & {});
  /** The mode chosen last. Which ones exist is known further down, so look it up before use. */
  readonly modeId: string;
}

/** One finished match, small enough to keep hundreds. */
export interface SavedResult {
  /** ISO date and time. */
  readonly date: string;
  readonly modeId: string;
  readonly robotId: string;
  readonly level: AssistLevel;
  readonly treeValue: TreeValue;
  readonly seconds: number;
  readonly total: number;
  readonly earned: number;
  readonly penalties: number;
  readonly trees: number;
  /** Only for matches against an opponent. */
  readonly opponent?: SavedOpponent;
  /** Only for drills. */
  readonly drill?: SavedDrill;
}

/** What a drill was about, see DrillDefinition. */
export interface SavedDrill {
  /** Null for a run that did not count. */
  readonly value: number | null;
  readonly stars: number;
}

export interface SavedOpponent {
  readonly robotId: string;
  readonly skill: BotSkill;
  readonly total: number;
}
