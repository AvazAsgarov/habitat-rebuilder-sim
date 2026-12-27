/**
 * The learning path: which skills a driver needs, in the order that helps most. Nothing is locked,
 * the path only says what to try next. What is done follows from the saved results, so a player from
 * before there was a path finds everything that was already reached.
 */
import type { BotSkill } from '../control/bot/types';
import { BOT_SKILLS } from '../control/bot';
import type { TeamScore } from '../rules/types';
import { CONTAINERS_PER_TEAM } from '../spec/field';
import { MATCH_SECONDS } from '../spec/rules';
import { mostStars, type BestRun } from './best-runs';
import { isForTwo } from './company';
import type { SavedResult, Stars } from './types';

type Target =
  /** Stars in a drill, with any robot. */
  | { readonly kind: 'stars'; readonly stars: Exclude<Stars, 0> }
  /** A piece in the hand that has come over the bumper. */
  | { readonly kind: 'cross' }
  /** One block that stands in a container at the end. */
  | { readonly kind: 'block' }
  /** Finished trees in one match. */
  | { readonly kind: 'trees'; readonly trees: number }
  /** A whole match with so many trees and without a penalty. */
  | { readonly kind: 'clean'; readonly trees: number }
  /** More points than this bot, or than a better one. */
  | { readonly kind: 'win'; readonly bot: BotSkill }
  /** All matches of a tournament, whoever won them. */
  | { readonly kind: 'tournament' };

export interface Skill {
  readonly id: string;
  readonly title: string;
  /** Why it matters, in one short sentence. */
  readonly why: string;
  /** Where to train it. The target has to be reached in every one of them. */
  readonly modeIds: readonly [string, ...string[]];
  readonly target: Target;
  /** Whoever reaches this has shown the same in a match, and needs no drill for it. */
  readonly orElse?: Target;
  /**
   * The bot to start it with. Whoever reaches the target against a better one is done as well. Stars
   * ask for a time, so they begin with the bot that leaves most of it.
   */
  readonly bot?: BotSkill;
}

/** The drills against the clock and the wall. A test compares them with the list of modes. */
const DRIVING_DRILLS = ['ramp-run', 'precision', 'nursery-rush'] as const;

/**
 * What every robot has to do, then matches, then the best that is possible. A new player begins
 * without a clock. Whatever a match cannot do without comes before that match: nobody who has built
 * four trees is asked to carry a piece over the bumper.
 */
export const SKILLS: readonly Skill[] = [
  {
    id: 'bumper',
    title: 'Get over the bumper',
    why: 'Every piece has to come across it.',
    modeIds: ['free-practice'],
    target: { kind: 'cross' },
  },
  {
    id: 'first-block',
    title: 'Place a block',
    why: 'Every tree begins with one.',
    modeIds: ['free-practice'],
    target: { kind: 'block' },
  },
  {
    id: 'first-tree',
    title: 'Finish a tree',
    why: 'The cone on top brings the most points.',
    modeIds: ['solo-match'],
    target: { kind: 'trees', trees: 1 },
  },
  {
    id: 'no-touch',
    title: 'Two trees in one container',
    why: 'There is room for two, if nothing touches.',
    modeIds: ['precision'],
    target: { kind: 'stars', stars: 1 },
    orElse: { kind: 'clean', trees: CONTAINERS_PER_TEAM + 1 },
  },
  {
    id: 'clean-match',
    title: 'Play without a penalty',
    why: 'The worst penalty costs more than two trees.',
    modeIds: ['solo-match'],
    target: { kind: 'clean', trees: 1 },
  },
  {
    id: 'rival',
    title: 'Collect before a rival',
    why: 'Both teams take from one nursery.',
    modeIds: ['nursery-rush'],
    target: { kind: 'stars', stars: 1 },
    orElse: { kind: 'win', bot: 'rookie' },
    bot: 'rookie',
  },
  {
    id: 'beat-rookie',
    title: 'Beat Rookie',
    why: 'In a real match you are never alone.',
    modeIds: ['bot-match'],
    target: { kind: 'win', bot: 'rookie' },
    bot: 'rookie',
  },
  {
    id: 'last-seconds',
    title: 'Decide in 30 seconds',
    why: 'At the end there is time for one thing only.',
    modeIds: ['last-seconds'],
    target: { kind: 'stars', stars: 3 },
  },
  {
    id: 'two-stars',
    title: 'Drive for two stars',
    why: 'A drill trains what costs you time in a match.',
    modeIds: DRIVING_DRILLS,
    target: { kind: 'stars', stars: 2 },
    bot: 'rookie',
  },
  {
    id: 'three-trees',
    title: 'Three trees in one match',
    why: 'Now every trip has to count.',
    modeIds: ['solo-match'],
    target: { kind: 'trees', trees: 3 },
  },
  {
    id: 'beat-regular',
    title: 'Beat Regular',
    why: 'It makes few mistakes.',
    modeIds: ['bot-match'],
    target: { kind: 'win', bot: 'regular' },
    bot: 'regular',
  },
  {
    id: 'all-stars',
    title: 'Drive for three stars',
    why: 'Champion is fast and exact. Be both.',
    modeIds: DRIVING_DRILLS,
    target: { kind: 'stars', stars: 3 },
    bot: 'rookie',
  },
  {
    id: 'beat-champion',
    title: 'Beat Champion',
    why: 'It is the best driver we could build.',
    modeIds: ['bot-match'],
    target: { kind: 'win', bot: 'champion' },
    bot: 'champion',
  },
  {
    id: 'tournament',
    title: 'Play a tournament',
    why: 'One good match is luck. Five are skill.',
    modeIds: ['tournament'],
    target: { kind: 'tournament' },
  },
];

/** Everything that is known about a player. */
export interface Evidence {
  readonly results: readonly SavedResult[];
  readonly runs: readonly BestRun[];
  /** Ids of steps that were reached in the middle of a match, see steps.ts. */
  readonly steps: readonly string[];
}

export interface Step {
  readonly skill: Skill;
  readonly isDone: boolean;
  /** How much of it is reached, from 0 to 1. */
  readonly share: number;
  /** The modes in which something is still missing. */
  readonly missing: readonly string[];
  /** The mode to start for it: the first one of those. */
  readonly modeId: string;
}

/** All skills, with what is done and where to go on. */
export const pathOf = (evidence: Evidence): readonly Step[] =>
  SKILLS.map((skill) => {
    const { modeIds } = skill;
    const shares = modeIds.map((modeId) => shareOf(skill, modeId, evidence));
    const missing = modeIds.filter((_, index) => shares[index]! < 1);
    return {
      skill,
      isDone: missing.length === 0,
      share: shares.reduce((sum, share) => sum + share, 0) / shares.length,
      missing,
      modeId: missing[0] ?? modeIds[0],
    };
  });

/** What to do next, or null when everything is done. */
export const nextStep = (path: readonly Step[]): Step | null =>
  path.find(({ isDone }) => !isDone) ?? null;

/**
 * One match for every skill that a match has proved. They have to be kept, however many matches
 * follow, or a step of the path would open again.
 */
export const proofs = (results: readonly SavedResult[]): readonly SavedResult[] =>
  SKILLS.flatMap((skill) => results.find((result) => proves(result, skill)) ?? []);

/**
 * Whether a match can still do this step after its driver went back so often. Who goes back can try
 * as often as it takes, so from the first time on only the first things that a new player does count.
 * Nobody can go back in a tournament, so that never closes its step.
 * This is the one place that knows it: the match asks here, and `lacks` does for a match that is over.
 */
export const isOpenAfter = ({ target }: Skill, rewinds: number): boolean =>
  rewinds === 0 || target.kind === 'tournament' || isEarly(target);

/** What a new player does first. It counts wherever it is done: in practice and in a drill, too. */
const isEarly = (target: Target): boolean =>
  target.kind === 'cross' ||
  target.kind === 'block' ||
  (target.kind === 'trees' && target.trees === 1);

/**
 * Whether a step can be reached in the middle of a match of this kind: the moment itself is the
 * proof. Whether a match was won or clean is known when it is over.
 */
export const isSeenIn = (
  { target }: Skill,
  { isDrill, hasClock }: { readonly isDrill: boolean; readonly hasClock: boolean },
): boolean => isEarly(target) || (target.kind === 'trees' && hasClock && !isDrill);

/** What a driver has done in a match so far. */
interface Deeds extends Pick<TeamScore, 'earned' | 'trees'> {
  /** A piece in the hand has come over the bumper. */
  readonly hasCrossed: boolean;
}

/** Whether that is enough already. */
export function isReached(
  skill: Skill,
  { hasCrossed, earned, trees }: Deeds,
  rewinds: number,
): boolean {
  const { target } = skill;
  if (!isOpenAfter(skill, rewinds)) return false;
  switch (target.kind) {
    case 'cross':
      return hasCrossed;
    case 'block':
      return earned > 0;
    case 'trees':
      return trees >= target.trees;
    default:
      return false;
  }
}

/** Steps for which the newest match lacks only that its driver never went back. */
export function lostToRewinds(evidence: Evidence): readonly Skill[] {
  const [newest] = evidence.results;
  if (!newest) return [];
  return pathOf(evidence)
    .filter(({ skill, isDone }) => !isDone && lacks(newest, skill).join() === 'rewind')
    .map(({ skill }) => skill);
}

function shareOf(skill: Skill, modeId: string, { results, runs, steps }: Evidence): number {
  const { id, target } = skill;
  if (steps.some((reached) => reached === id || isBelow(target, reached))) return 1;
  if (results.some((result) => proves(result, skill))) return 1;
  // The results of drills go after a while, the best runs stay.
  if (runs.some((run) => showsInDrill(run.modeId, run.value, target))) return 1;
  if (target.kind === 'stars') {
    const inDrill = results.filter((result) => result.modeId === modeId);
    const stars = Math.max(mostStars(runs, modeId), ...inDrill.map(starsOf));
    return Math.min(1, stars / target.stars);
  }
  if (target.kind !== 'trees') return 0;
  const matches = results.filter(
    (one) => !one.drill && lacks(one, skill).every((lack) => lack === 'trees'),
  );
  return Math.max(0, ...matches.map(({ trees }) => trees)) / target.trees;
}

/**
 * Before 0.6 a match kept only the step that it was played for, and nothing about what a player does
 * on the way there. Three trees are counted in matches only, and there every piece comes from afar.
 */
function isBelow(target: Target, stepId: string): boolean {
  const reached = SKILLS.find(({ id }) => id === stepId)?.target;
  if (reached?.kind !== 'trees') return false;
  if (target.kind === 'cross') return !isEarly(reached);
  return target.kind === 'block' || (target.kind === 'trees' && target.trees < reached.trees);
}

/** Free practice can take hours. */
const isInTime = ({ seconds }: SavedResult): boolean => seconds < MATCH_SECONDS + 1;

const starsOf = ({ drill }: SavedResult): Stars => drill?.stars ?? 0;

/** Whoever finishes one of these drills, with stars or without, has shown this on the way. */
const SHOWN_BY: Partial<Record<Target['kind'], readonly string[]>> = {
  cross: ['ramp-run', 'nursery-rush'],
  block: ['precision'],
  trees: ['precision'],
};
const showsInDrill = (modeId: string, value: number, target: Target): boolean =>
  isEarly(target) &&
  (SHOWN_BY[target.kind]?.includes(modeId) ?? false) &&
  // Precision ends at the first touch, with 0 mm. That may be long before the tree is finished.
  (target.kind !== 'trees' || value > 0);

/** What a result can lack for a skill. */
export type Lack =
  /** Two people played it, and the path is about one. */
  | 'alone'
  /** Its driver went back, see `isOpenAfter`. */
  | 'rewind'
  /** It was a drill, or free practice, which can take hours. */
  | 'match'
  /** It ended before the clock did. */
  | 'time'
  | 'cross'
  | 'block'
  | 'trees'
  /** There was a penalty, during play or at the end. */
  | 'clean'
  /** The bot had as many points or more, or it was an easier one. */
  | 'points'
  /** Only drills give them, see `shareOf`. */
  | 'stars'
  /** No single match shows it: whoever keeps the table tells when the last one is over. */
  | 'tournament';

/**
 * Everything that this result lacks for a skill. What a new player does first counts in every mode,
 * the rest needs a match. The page tells the player from this list what was missing.
 */
export function lacks(result: SavedResult, skill: Skill): readonly Lack[] {
  if (isForTwo(result)) return ['alone'];
  const { target, orElse } = skill;
  if (orElse && lacks(result, { ...skill, target: orElse, orElse: undefined }).length === 0) {
    return [];
  }
  const { trees, earned, penalties, total, seconds, rewinds = 0, opponent, drill } = result;
  const lack = (name: Lack, isMissing: boolean): readonly Lack[] => (isMissing ? [name] : []);
  // Points of a drill are not kept, but its number says that all of it was done.
  if (drill && isEarly(target)) {
    const isShown = drill.value !== null && showsInDrill(result.modeId, drill.value, target);
    return lack(target.kind as 'cross' | 'block' | 'trees', !isShown);
  }
  const isMatch = !drill && isInTime(result);
  const whole = [...lack('match', !isMatch), ...lack('time', seconds < MATCH_SECONDS)];
  const rewind = lack('rewind', !isOpenAfter(skill, rewinds));
  switch (target.kind) {
    case 'stars':
      return [...rewind, 'stars'];
    case 'cross':
      // Nothing stands in a container that did not come over the bumper.
      return lack('cross', earned <= 0);
    case 'block':
      return lack('block', earned <= 0);
    case 'trees':
      return [
        ...rewind,
        ...lack('match', !isEarly(target) && !isMatch),
        ...lack('trees', trees < target.trees),
      ];
    case 'clean':
      return [
        ...rewind,
        ...whole,
        ...lack('trees', trees < target.trees),
        ...lack('clean', penalties !== 0),
      ];
    case 'win': {
      const isBeaten =
        opponent?.skill !== undefined &&
        total > opponent.total &&
        BOT_SKILLS.indexOf(opponent.skill) >= BOT_SKILLS.indexOf(target.bot);
      return [...rewind, ...whole, ...lack('points', !isBeaten)];
    }
    case 'tournament':
      return ['tournament'];
  }
}

/** Whether this result alone is enough. */
export const proves = (result: SavedResult, skill: Skill): boolean =>
  lacks(result, skill).length === 0;
