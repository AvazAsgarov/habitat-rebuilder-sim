import type { BotSkill } from '../control/bot/types';
import type { KeySetId, Side } from '../control/key-sets';
import type { AssistLevel, Pace } from '../control/types';
import type { Facing, Team } from '../spec/field';
import type { PenaltyId, TreeValue } from '../spec/rules';

export type Quality = 'auto' | 'high' | 'balanced' | 'fast';
export type PieceLook = 'white' | 'colour';
export type TextSize = 'normal' | 'large' | 'largest';
/** The keys below the field: `auto` shows them until the first match is finished. */
export type KeyBar = 'auto' | 'shown' | 'hidden';
/** 0 is off, 3 is the loudest. */
export type Volume = 0 | 1 | 2 | 3;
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
  readonly textSize: TextSize;
  readonly camera: CameraMode;
  readonly keyBar: KeyBar;
  readonly volume: Volume;
  readonly robotId: string;
  /** Where the player starts. Two friends sit as they play: the left one is blue. */
  readonly side: Team;
  /** What the robot looks at when a match starts. Drills have a start of their own. */
  readonly facing: Facing;
  readonly botSkill: BotSkill;
  /** The bot drives the same robot as the player, or this one. */
  readonly botRobot: 'same' | (string & {});
  /** Two people share the robot, in the modes that allow it. */
  readonly crew: boolean;
  /** Which of them has the wheels. The other one has the arm and the claw. */
  readonly driver: Side;
  /**
   * What the one on the left has for matches against a friend. Null until one of the two chooses:
   * then it is what they play with alone.
   */
  readonly first: FriendSettings | null;
  /** The friend on the right. Null until one of the two chooses: a fair match begins the same for both. */
  readonly friend: FriendSettings | null;
  /** The keys of two people. */
  readonly keySet: KeySetId;
  /** What was tried out on this keyboard, or what two people did not want to try. */
  readonly keysChecked: readonly KeysChecked[];
  /** The mode chosen last. Which ones exist is known further down, so look it up before use. */
  readonly modeId: string;
}

/**
 * Two friends hold more keys at once than a crew, and other ones. So each of them, and each set of
 * keys, has a check of its own.
 */
export type KeysChecked = `${'friends' | 'crew'}-${KeySetId}`;

/** What one of two friends has chosen. */
export interface FriendSettings {
  readonly robotId: string;
  readonly level: AssistLevel;
  /** Null until one was chosen, as in Settings. */
  readonly pace: Pace | null;
  readonly camera: CameraMode;
  readonly facing: Facing;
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
  /** Two people shared the robot. */
  readonly crew?: true;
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
  /** Only in drills with situations. */
  readonly situation?: string;
}

export interface SavedOpponent {
  readonly robotId: string;
  /** Missing for a friend at the same keyboard. */
  readonly skill?: BotSkill;
  readonly total: number;
}

/** Five matches in a row, as on the day of the finals. How it goes on: src/modes/tournament. */
export interface Tournament {
  /** The teams, the pieces of every match and the results of the others are drawn with it. */
  readonly seed: number;
  /** A team has one robot for the whole day. */
  readonly robotId: string;
  /** Two people share it. */
  readonly crew: boolean;
  /** Points for a finished tree, the same in all matches. */
  readonly treeValue: TreeValue;
  /** In every round each of the six teams plays once. */
  readonly rounds: readonly Round[];
}

export interface Round {
  /** Id of the team that the player meets. */
  readonly rival: string;
  /** The other two matches of this round. */
  readonly others: readonly OtherMatch[];
  /** How often the player began the match. Every time the pieces lie in other places. */
  readonly starts: number;
  /** Null until the match was played to the end. */
  readonly result: RoundResult | null;
}

export type OtherMatch = readonly [TeamPoints, TeamPoints];

export interface TeamPoints {
  readonly team: string;
  readonly points: number;
}

export interface RoundResult {
  readonly points: number;
  readonly trees: number;
  readonly rivalPoints: number;
  /** What the player lost by each rule, as negative points. */
  readonly costs: Readonly<Partial<Record<PenaltyId, number>>>;
}
