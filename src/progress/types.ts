import type { BotSkill } from '../control/bot/types';
import type { AssistLevel, Pace } from '../control/types';
import type { TreeValue } from '../spec/rules';

export type Quality = 'auto' | 'high' | 'balanced' | 'fast';
export type PieceLook = 'white' | 'colour';
/** The keys below the field: `auto` shows them until the first match is finished. */
export type KeyBar = 'auto' | 'shown' | 'hidden';
export type CameraMode = 'driver' | 'chase' | 'top' | 'claw';

export interface Settings {
  readonly level: AssistLevel;
  /** Null until the player has chosen one. `paceOf` gives the one that counts. */
  readonly pace: Pace | null;
  readonly treeValue: TreeValue;
  /** Hard hits break something on a robot. */
  readonly breakdowns: boolean;
  readonly quality: Quality;
  readonly pieceLook: PieceLook;
  readonly camera: CameraMode;
  readonly keyBar: KeyBar;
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
  /** The fastest one that the player used. */
  readonly pace: Pace;
  readonly treeValue: TreeValue;
  readonly seconds: number;
  /** Points are 0 for a drill, which is about something else. */
  readonly total: number;
  readonly earned: number;
  readonly penalties: number;
  readonly trees: number;
  /** How often the player went back in the match. Such a match is practice. Missing for never. */
  readonly rewinds?: number;
  /** Only for matches in which a robot could break. */
  readonly breakdowns?: true;
  /** Only for matches against an opponent. */
  readonly opponent?: SavedOpponent;
  /** Only for drills. The best ones are in best-runs.ts. */
  readonly drill?: SavedDrill;
}

export type Stars = 0 | 1 | 2 | 3;

export type Better = 'higher' | 'lower';

/** What a drill was about, see DrillDefinition. */
export interface SavedDrill {
  /** Null for a run that did not count. */
  readonly value: number | null;
  readonly stars: Stars;
}

export interface SavedOpponent {
  readonly robotId: string;
  readonly skill: BotSkill;
  readonly total: number;
}
