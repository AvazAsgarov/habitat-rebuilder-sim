/** What a mode is, what a match is started with, what it tells while it runs, and its result. */
import type { WayOff } from '../control';
import type { BotOptions, BotSkill, Standstill } from '../control/bot/types';
import type { AssistLevel, Pace } from '../control/types';
import type { Building } from '../rules';
import type { RuleEvent, TeamScore } from '../rules/types';
import type { Damage, SceneFrame, WorldSetup } from '../sim/types';
import type { CameraMode } from '../progress/types';
import type { Facing, Team } from '../spec/field';
import type { RuleId, TreeValue } from '../spec/rules';
import type { Vec3 } from '../shared/math';
import type { DrillDefinition, DrillOutcome, DrillStatus, Stars } from './drill';
import type { Track } from '../replay/track';
import type { Rescues } from './rescues';
import type { Work } from './work';

/** Where the home screen shows a mode: under Play, Train or Think. */
export type ModeGroup = 'play' | 'train' | 'think';

/** A way to play. A new mode is one folder in src/modes plus one line in src/modes/list.ts. */
export interface ModeDefinition {
  readonly id: string;
  readonly title: string;
  /** A few words for the home screen: what makes it different. */
  readonly summary: string;
  /** Without one the mode starts from a page of its own, like a match against a friend. */
  readonly group?: ModeGroup;
  /** Null plays without a clock. */
  readonly seconds: number | null;
  /** A second robot is on the field, driven by a bot or by a friend at the same keyboard. */
  readonly opponent?: 'bot' | 'friend';
  /** One match of a tournament. The tournament says against whom, and nobody starts it alone. */
  readonly isTournament?: true;
  /** Nobody drives. Bots play the match, and the player judges it. */
  readonly isJudged?: true;
  /** The mode is a drill: a judge measures one skill and ends it. */
  readonly drill?: DrillDefinition;
  /** Every match in this mode starts in this camera. Without one it starts in the chosen camera. */
  readonly camera?: CameraMode;
  createSetup(options: SetupOptions): WorldSetup;
}

export interface SetupOptions {
  readonly seed: number;
  readonly robotId: string;
  readonly team: Team;
  /** The containers if it is missing. */
  readonly facing?: Facing;
  /** Needed by modes with an opponent, ignored by all others. */
  readonly opponent?: OpponentOptions;
}

export interface BotOpponent {
  readonly robotId: string;
  readonly skill: BotSkill;
}

/** A friend has a robot, a level of help, a speed and a start of their own. */
export interface FriendOpponent {
  readonly robotId: string;
  readonly level: AssistLevel;
  /** Full pace if it is missing. In a result: the fastest one that the friend used. */
  readonly pace?: Pace;
  readonly facing?: Facing;
}

export type OpponentOptions = BotOpponent | FriendOpponent;

export const isBot = <T extends OpponentOptions>(opponent: T): opponent is T & BotOpponent =>
  'skill' in opponent;

export interface SessionOptions extends SetupOptions {
  readonly modeId: string;
  readonly level: AssistLevel;
  /** Full pace if it is missing. */
  readonly pace?: Pace;
  readonly treeValue: TreeValue;
  /** Hard hits break something on a robot. Off if it is missing. */
  readonly breakdowns?: boolean;
  /** A bot drives the player's robot, as in the strategy lab. The player only watches. */
  readonly pilot?: Pick<BotOptions, 'skill' | 'plan'>;
  /** In a match to judge bots drive both robots, and each breaks these rules on purpose. */
  readonly careless?: Readonly<Record<Team, readonly RuleId[]>>;
  /** Two people share the robot: one drives, the other has the arm and the claw. See `allowsCrew`. */
  readonly crew?: boolean;
}

/** One score for each team with a robot on the field. */
export type Scores = Readonly<Partial<Record<Team, TeamScore>>>;

/**
 * countdown (3 s) - running - settling (robots off, pieces come to rest) - finished. Going back leads
 * to a countdown of 1 s, in which the match clock and the world stand still.
 */
export type SessionPhase = 'countdown' | 'running' | 'settling' | 'finished';

/** What the display and the camera say about a robot that a person drives. */
export interface RobotStatus {
  readonly team: Team;
  readonly speed: number;
  readonly current: number;
  readonly toolPoint: Vec3;
  readonly gripClosed: boolean;
  /** It has let go, but the fingers or the pieces still move. To leave now would take them along. */
  readonly isHandOpening: boolean;
  /** It has closed on nothing, or it has lost what it had. */
  readonly isHandShut: boolean;
  readonly carrying: number;
  /** How many of the carried pieces are cones. */
  readonly cones: number;
  readonly rescueIn: number | null;
  /** It has lain on its back or its side for a second. True until it stands or a rescue begins. */
  readonly hasFallen: boolean;
  /** It has driven on the bumper for two seconds without getting on. True until it is off. */
  readonly isStuckOnBumper: boolean;
  /** Its low hand has met the bumper, and for two seconds it has not got on. True until it is off. */
  readonly isHandAtBumper: boolean;
  /** It has driven back for two seconds, and a container holds its low hand. True until it is out. */
  readonly isHandInContainer: boolean;
  /** Set while the robot hangs on a fallen cone: the way it has to drive to get off. */
  readonly wayOffCone: WayOff | null;
  /** Set while anything else holds it, after three seconds with a drive key: the way it came. */
  readonly wayFree: WayOff | null;
  /** One of two people has pressed the key for a rescue, but not long enough to get it. */
  readonly isRescueAsked: boolean;
  /** A rescue costs nothing here: the robot is completely inside its own Starting Plot. */
  readonly isRescueFree: boolean;
  /** What it holds at 0:00 costs nothing: it is completely inside the nursery, or this is a drill. */
  readonly isKeepingFree: boolean;
  /** Loose pieces on this team's side: the fourth one costs 300. */
  readonly loose: number;
  /** What its team can go on building with. */
  readonly building: Building;
}

/** The same moment, told to the one whose robot this is: `robot` is their own. */
export const seenBy = (status: SessionStatus, team: Team): SessionStatus =>
  status.friend?.team === team ? { ...status, robot: status.friend, friend: status.robot } : status;

/** Everything the match display and the camera need, about 60 times a second. */
export interface SessionStatus {
  readonly phase: SessionPhase;
  /** The fastest robot speed so far. The result counts for it. */
  readonly pace: Pace;
  /** All speeds so far, when the player has changed it: the stars of a drill ask for them. */
  readonly paces?: readonly Pace[];
  /** Seconds left in the countdown, whole match time played, and seconds left (null: no clock). */
  readonly countdown: number;
  readonly elapsed: number;
  readonly remaining: number | null;
  /**
   * The score if the match ended now. What a robot holds is on its way and costs nothing before the
   * match is over. A change shows once it has lasted (a quarter of a second for
   * a gain, half a second for a loss), together with its moment, so the numbers never flicker.
   * Each total is one that the referee gave within the last second. A change that began together
   * with it, such as a block that lands against the wall, is always part of it.
   */
  readonly scores: Scores;
  readonly robot: RobotStatus;
  /** Only in a match between two friends: the robot of the one on the right. */
  readonly friend?: RobotStatus;
  /** What hard hits did to each robot. Only in a match with breakdowns. */
  readonly damage?: Readonly<Partial<Record<Team, Damage>>>;
  /**
   * Only in a match against a bot: its robot has stood still for a while, and this is why.
   */
  readonly rivalStandstill?: Standstill;
  /** The robots that their teams have in their hands, for the picture. */
  readonly rescues?: Rescues;
  /** Only in drills. */
  readonly drill?: DrillStatus;
  /** How often the player went back in this match. */
  readonly rewinds: number;
  /** This mode allows it, and there is something to go back to. */
  readonly canRewind: boolean;
}

/**
 * Something worth showing the moment it happens. Points gained and lost follow the referee's present
 * score, so a tree that falls over takes its points back. Every change comes once, a short time after
 * it, when it is sure to last. All points of a match added up are its final score, except for what
 * stood on the field from the start.
 */
export interface Moment {
  readonly kind:
    /** A placed piece, a finished tree, or a penalty of the final state that is gone again. */
    | 'gain'
    /** The other way round: a stack that fell, or a piece that lies loose or touches a wall. */
    | 'loss'
    /** A penalty during play. */
    | 'penalty'
    /** This team went ahead, and the referee still sees it in front. */
    | 'lead'
    /** The last half minute begins. It comes once, with the player's team. */
    | 'last-seconds';
  readonly team: Team;
  /** Points of this moment, negative for a loss or a penalty, 0 without points. */
  readonly points: number;
  /**
   * What the points are for. Everything that happens to one stack at the same time is one moment:
   * S-TREE stands for a tree that was finished or lost, with all the points this changed.
   */
  readonly rule: RuleId | null;
  /** Where it happened, if it has a place. */
  readonly at: Vec3 | null;
  /** Everything that it is about, as indexes in WorldSetup.pieces: of a tree that fell, all three. */
  readonly pieces: readonly number[];
  /** Match time in seconds. */
  readonly time: number;
  /**
   * When it began, on the clock of the recording: a change of points comes late, when it is sure to
   * last, and after the end the recording runs on while the match clock stands. A replay stops here.
   */
  readonly since: number;
  /** Of a crossing: it was the other half of the bumper, or the lane beside the nursery. */
  readonly onBumper?: true;
  readonly inLane?: true;
  /** Of a hit: it was a push without a crash. */
  readonly byPush?: true;
}

export type OpponentResult = OpponentOptions & {
  readonly team: Team;
  readonly score: TeamScore;
  readonly log: readonly RuleEvent[];
  readonly damage?: MatchResult['damage'];
  readonly work?: Work;
};

export interface MatchResult {
  readonly modeId: string;
  readonly robotId: string;
  readonly level: AssistLevel;
  /** The fastest one that the player used. */
  readonly pace: Pace;
  /** All that the player used, the slowest first. Missing for a match at one speed. */
  readonly paces?: readonly Pace[];
  readonly team: Team;
  readonly seed: number;
  readonly treeValue: TreeValue;
  /** Seconds played. */
  readonly seconds: number;
  /** How often the player went back. Such a match is practice: it is never a best result. */
  readonly rewinds: number;
  readonly score: TeamScore;
  /** The team's penalties during play, in the order they happened. */
  readonly log: readonly RuleEvent[];
  /** What hard hits did to the player's robot. Only in a match with breakdowns. */
  readonly damage?: Pick<Damage, 'hardHits' | 'worn'>;
  /** How the player's robot worked. Only in a match against a bot, which has it as well. */
  readonly work?: Work;
  /** Set in modes with an opponent. Who won and why: `outcomeOf`. */
  readonly opponent?: OpponentResult;
  /** Two people shared the robot. */
  readonly crew?: true;
  /** Only in drills. */
  readonly drill?: DrillResult;
}

export interface DrillResult extends DrillOutcome {
  readonly stars: Stars;
  /** Only in drills with situations: the id of this one. */
  readonly situation?: string;
  /** Only in drills with a ghost, and only for a run that counts. */
  readonly track?: Track;
}

export interface SessionUpdate {
  readonly status: SessionStatus;
  readonly scene: SceneFrame;
  /** Penalties of both teams since the previous update. */
  readonly events: readonly RuleEvent[];
  /** What happened since the previous update, for effects and sounds. */
  readonly moments: readonly Moment[];
  /** Set once, when the phase becomes finished. */
  readonly result: MatchResult | null;
}
