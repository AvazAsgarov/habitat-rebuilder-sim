/**
 * The learning path: which skills a driver needs, in the order that helps most. Nothing is locked,
 * the path only says what to try next. What is done follows from the saved results, so a player from
 * before there was a path finds everything that was already reached.
 */
import type { BotSkill } from '../control/bot/types';
import { BOT_SKILLS } from '../control/bot';
import type { TeamScore } from '../rules/types';
import { MATCH_SECONDS, RULES } from '../spec/rules';
import { mostStars, type BestRun } from './best-runs';
import { isForTwo } from './company';
import type { SavedResult, Stars } from './types';

export type Target =
  /** Stars in a drill, with any robot. */
  | { readonly kind: 'stars'; readonly stars: Exclude<Stars, 0> }
  /** One block that stands in a container at the end. */
  | { readonly kind: 'block' }
  /** Finished trees in one match. */
  | { readonly kind: 'trees'; readonly trees: number }
  /** A whole match with a tree and without a penalty. */
  | { readonly kind: 'clean' }
  /** More points than this bot, or than a better one. */
  | { readonly kind: 'win'; readonly bot: BotSkill };

export interface Skill {
  readonly id: string;
  readonly title: string;
  /** Why it matters, in one short sentence. */
  readonly why: string;
  /** Where to train it. The target has to be reached in every one of them. */
  readonly modeIds: readonly [string, ...string[]];
  readonly target: Target;
  /**
   * The bot to start it with. Whoever reaches the target against a better one is done as well. Stars
   * ask for a time, so they begin with the bot that leaves most of it.
   */
  readonly bot?: BotSkill;
}

/** The drills against the clock and the wall. A test compares them with the list of modes. */
const DRIVING_DRILLS = ['ramp-run', 'precision', 'nursery-rush'] as const;

/**
 * Four things that every robot has to do, then matches, then the best that is possible. A new player
 * begins with a match and not with a drill: a match ends by itself, and one block is soon done.
 */
export const SKILLS: readonly Skill[] = [
  {
    id: 'first-block',
    title: 'Place a block',
    why: 'Every tree begins with one.',
    modeIds: ['solo-match'],
    target: { kind: 'block' },
  },
  {
    id: 'bumper',
    title: 'Get over the bumper',
    why: 'Every piece has to come across it.',
    modeIds: ['ramp-run'],
    target: { kind: 'stars', stars: 1 },
  },
  {
    id: 'no-touch',
    title: 'Place without a touch',
    why: `A piece at the wall costs ${-RULES['P-WALL'].points} points.`,
    modeIds: ['precision'],
    target: { kind: 'stars', stars: 1 },
  },
  {
    id: 'first-tree',
    title: 'Finish a tree',
    why: 'The cone on top brings the most points.',
    modeIds: ['solo-match'],
    target: { kind: 'trees', trees: 1 },
  },
  {
    id: 'clean-match',
    title: 'Play without a penalty',
    why: 'The worst penalty costs more than two trees.',
    modeIds: ['solo-match'],
    target: { kind: 'clean' },
  },
  {
    id: 'rival',
    title: 'Collect before a rival',
    why: 'Both teams take from one nursery.',
    modeIds: ['nursery-rush'],
    target: { kind: 'stars', stars: 1 },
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
 * as often as it takes, so from the first time on only a first block and a first tree count. This is
 * the one place that knows it: the match asks here, and `lacks` does for a match that is over.
 */
export const isOpenAfter = ({ target }: Skill, rewinds: number): boolean =>
  rewinds === 0 || target.kind === 'block' || (target.kind === 'trees' && target.trees === 1);

/**
 * Whether the present score of a match is enough already. Only for what a driver builds: whether a
 * match was won or clean is known when it is over.
 */
export function isReached(
  skill: Skill,
  { earned, trees }: Pick<TeamScore, 'earned' | 'trees'>,
  rewinds: number,
): boolean {
  const { target } = skill;
  if (!isOpenAfter(skill, rewinds)) return false;
  return target.kind === 'block' ? earned > 0 : target.kind === 'trees' && trees >= target.trees;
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
  if (steps.includes(id)) return 1;
  if (target.kind === 'stars') {
    const inDrill = results.filter((result) => result.modeId === modeId);
    const stars = Math.max(mostStars(runs, modeId), ...inDrill.map(starsOf));
    return Math.min(1, stars / target.stars);
  }
  if (results.some((result) => proves(result, skill))) return 1;
  if (target.kind !== 'trees') return 0;
  const matches = results.filter((one) => lacks(one, skill).every((lack) => lack === 'trees'));
  return Math.max(0, ...matches.map(({ trees }) => trees)) / target.trees;
}

/** Free practice can take hours. */
const isInTime = ({ seconds }: SavedResult): boolean => seconds < MATCH_SECONDS + 1;

const starsOf = ({ drill }: SavedResult): Stars => drill?.stars ?? 0;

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
  | 'block'
  | 'trees'
  /** There was a penalty, during play or at the end. */
  | 'clean'
  /** The bot had as many points or more, or it was an easier one. */
  | 'points'
  /** Only drills give them, see `shareOf`. */
  | 'stars';

/**
/**
 * Everything that this result lacks for a skill. A first block and a first tree count in every mode,
 * the rest needs a match. The page tells the player from this list what was missing.
 */
export function lacks(result: SavedResult, skill: Skill): readonly Lack[] {
  if (isForTwo(result)) return ['alone'];
  const { target } = skill;
  const { trees, earned, penalties, total, seconds, rewinds = 0, opponent, drill } = result;
  const lack = (name: Lack, isMissing: boolean): readonly Lack[] => (isMissing ? [name] : []);
  const isDrill = drill !== undefined;
  const isMatch = !isDrill && isInTime(result);
  const whole = [...lack('match', !isMatch), ...lack('time', seconds < MATCH_SECONDS)];
  const rewind = lack('rewind', !isOpenAfter(skill, rewinds));
  switch (target.kind) {
    case 'stars':
      return [...rewind, 'stars'];
    case 'block':
      return [...lack('match', isDrill), ...lack('block', earned <= 0)];
    case 'trees':
      return [
        ...rewind,
        ...lack('match', target.trees === 1 ? isDrill : !isMatch),
        ...lack('trees', trees < target.trees),
      ];
    case 'clean':
      return [
        ...rewind,
        ...whole,
        ...lack('trees', trees === 0),
        ...lack('clean', penalties !== 0),
      ];
    case 'win': {
      const isBeaten =
        opponent?.skill !== undefined &&
        total > opponent.total &&
        BOT_SKILLS.indexOf(opponent.skill) >= BOT_SKILLS.indexOf(target.bot);
      return [...rewind, ...whole, ...lack('points', !isBeaten)];
    }
  }
}

/** Whether this result alone is enough. */
export const proves = (result: SavedResult, skill: Skill): boolean =>
  lacks(result, skill).length === 0;
