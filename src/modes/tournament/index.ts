/**
 * Tournament day: five matches in a row against five teams, with one table over them. A tournament
 * never changes a match. It says which one comes next and keeps what came out:
 *
 *   let day = begin(seed, { robotId, crew, treeValue });
 *   const next = nextMatch(day);        // the rival and the seed of the nursery, or null at the end
 *   day = start(day);                   // it counts as begun, whatever happens now
 *   day = add(day, result);             // the MatchResult of a whole match
 *   tableOf(day);                       // all six teams, the best one in front
 *
 * src/progress keeps it between two visits.
 */
import { BOT_SKILLS } from '../../control/bot';
import type { BotSkill } from '../../control/bot/types';
import type { OtherMatch, Round, RoundResult, Tournament } from '../../progress/types';
import { createRandom, type Random } from '../../shared/random';
import { MATCH_SECONDS, type PenaltyId, type TreeValue } from '../../spec/rules';
import type { MatchResult } from '../types';
import { MATCH_BOOK, matchesOf, type MatchBook } from './match-book';
import { RIVALS, rivalOf, strengthOf, type Rival } from './rivals';

export type { Rival } from './rivals';
export type { OtherMatch, Round, RoundResult, Tournament } from '../../progress/types';
export { rivalOf } from './rivals';
export { tableOf, type TableRow } from './table';
export { lessonOf, type Cost, type Lesson } from './lesson';

/** How many teams of each level come. Together with the player they are six, so each plays five times. */
const FIELD: Readonly<Record<BotSkill, number>> = { rookie: 2, regular: 2, champion: 1 };

/** Who the player is in a tournament, from its first match to its last. */
export type OwnTeam = Pick<Tournament, 'robotId' | 'crew' | 'treeValue'>;

/** The same seed always brings the same teams, nurseries and results of the others. */
export function begin(seed: number, own: OwnTeam, book: MatchBook = MATCH_BOOK): Tournament {
  const random = createRandom(seed);
  const rivals = BOT_SKILLS.flatMap((skill) =>
    shuffled(
      RIVALS.filter((one) => one.skill === skill),
      random,
    ).slice(0, FIELD[skill]),
  ).sort((one, other) => strengthOf(one) - strengthOf(other));
  const rounds = rivals.map(({ id }, index): Round => ({
    rival: id,
    others: pairsBeside(index, rivals).map((pair) => drawFrom(book, pair, own.treeValue, random)),
    starts: 0,
    result: null,
  }));
  return { seed, ...own, rounds };
}

export interface NextMatch {
  /** 0 for the first one. */
  readonly index: number;
  /** How many matches the tournament has. */
  readonly of: number;
  readonly rival: Rival;
  /** Of the nursery and of the bot. */
  readonly seed: number;
}

/** Null when all matches were played. */
export function nextMatch(tournament: Tournament): NextMatch | null {
  const index = tournament.rounds.findIndex(({ result }) => result === null);
  const round = tournament.rounds[index];
  if (!round) return null;
  return {
    index,
    of: tournament.rounds.length,
    rival: rivalOf(round.rival)!,
    seed: nurserySeed(tournament.seed, index, round.starts),
  };
}

/** The player begins the next match and sees its pieces. If it is left, others lie there next time. */
export function start(tournament: Tournament): Tournament {
  const next = nextMatch(tournament);
  return next
    ? withRound(tournament, next.index, ({ starts }) => ({ starts: starts + 1 }))
    : tournament;
}

/**
 * With this result. It finds its round by the seed. The same tournament comes back when the result
 * does not count: the match was stopped early, it belongs to another tournament, or its round was
 * played in another tab meanwhile.
 */
export function add(tournament: Tournament, match: MatchResult): Tournament {
  if (match.seconds < MATCH_SECONDS) return tournament;
  const index = tournament.rounds.findIndex(({ starts, result }, round) => {
    const seeds = Array.from({ length: starts }, (_, i) => nurserySeed(tournament.seed, round, i));
    return result === null && seeds.includes(match.seed);
  });
  return index < 0 ? tournament : withRound(tournament, index, () => ({ result: resultOf(match) }));
}

/** False when a team or the shape of an older version is not known any more. */
export const isPlayable = ({ rounds }: Tournament): boolean =>
  rounds.every(({ rival, others }) =>
    [rival, ...others.flat().map(({ team }) => team)].every((id) => rivalOf(id) !== undefined),
  );

const withRound = (
  tournament: Tournament,
  index: number,
  change: (round: Round) => Partial<Round>,
): Tournament => ({
  ...tournament,
  rounds: tournament.rounds.map((round, i) =>
    i === index ? { ...round, ...change(round) } : round,
  ),
});

/** Far enough apart that no two starts of a tournament share a nursery. */
const nurserySeed = (seed: number, round: number, starts: number): number =>
  Math.floor(createRandom(seed + 1 + round + 5 * starts)() * 2 ** 32);

/**
 * The teams sit in a ring, and the rival of the player steps out. Whoever has the same number of
 * seats to that gap plays each other. In five rounds everybody meets everybody once.
 */
function pairsBeside<T>(gap: number, ring: readonly T[]): (readonly [T, T])[] {
  const seat = (steps: number): T => ring[(gap + steps + ring.length) % ring.length]!;
  return Array.from({ length: (ring.length - 1) / 2 }, (_, i) => [seat(i + 1), seat(-i - 1)]);
}

/** One of the matches that these two really played. */
function drawFrom(
  book: MatchBook,
  [one, other]: readonly [Rival, Rival],
  treeValue: TreeValue,
  random: Random,
): OtherMatch {
  const matches = matchesOf(book, one.id, other.id);
  const { teams, points, trees } = matches[Math.floor(random() * matches.length)]!;
  const worth = (side: 0 | 1) => ({
    team: teams[side],
    points: points[side] - trees[side] * (BOOKED_TREE - treeValue),
  });
  return [worth(0), worth(1)];
}

/** The book was played with it. With another value every finished tree changes a score by the difference. */
const BOOKED_TREE = 140;

function resultOf({ score, log, opponent }: MatchResult): RoundResult {
  const costs: Partial<Record<PenaltyId, number>> = {};
  for (const { rule, points } of [...log, ...score.items]) {
    if (points < 0) costs[rule as PenaltyId] = (costs[rule as PenaltyId] ?? 0) + points;
  }
  return { points: score.total, trees: score.trees, rivalPoints: opponent!.score.total, costs };
}

function shuffled<T>(items: readonly T[], random: Random): T[] {
  const left = [...items];
  return items.map(() => left.splice(Math.floor(random() * left.length), 1)[0]!);
}
