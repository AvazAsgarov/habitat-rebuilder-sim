/**
 * The tournament of the trailer. The four matches before the last one are not made up: a team with the
 * same robot has played them against these teams, and they stand in the match book.
 */
import { begin, tableOf, type Tournament } from '../../../src/modes/tournament';
import { MATCH_BOOK, matchesOf, type BookedMatch } from '../../../src/modes/tournament/match-book';
import { RIVALS } from '../../../src/modes/tournament/rivals';

const ROBOT = 'roller-tube';
/** The team that plays as the player of the film does. */
const TWIN = RIVALS.find(({ robotId, skill }) => robotId === ROBOT && skill === 'regular')!.id;
/** The matches before the last one. */
const PLAYED = 4;
/** So many days are looked at. */
const DAYS = 200;

const own = { robotId: ROBOT, crew: false, treeValue: 140 } as const;

function withResults(day: Tournament, played: readonly BookedMatch[]): Tournament {
  const rounds = day.rounds.map((round, i) => {
    const match = played[i];
    if (!match) return round;
    const [points, rivalPoints] = match.points;
    const result = { points, rivalPoints, trees: match.trees[0], costs: {} };
    return { ...round, starts: 1, result };
  });
  return { ...day, rounds };
}

/** Every way in which these matches can have gone, as the book knows them. */
function* ways(rivals: readonly string[]): Generator<readonly BookedMatch[]> {
  const [first, ...others] = rivals;
  if (!first) return yield [];
  for (const match of matchesOf(MATCH_BOOK, TWIN, first)) {
    for (const rest of ways(others)) yield [match, ...rest];
  }
}

interface Day {
  readonly day: Tournament;
  readonly played: readonly BookedMatch[];
  /** Points between the player and the other team at the top. */
  readonly gap: number;
}

const rowOf = (day: Tournament, id: string | null) =>
  tableOf(day).find(({ rival }) => (rival?.id ?? null) === id)!;

/**
 * A day on which the fourth match brings the player one place up, and on which the last opponent is
 * the other team at the top. It drives a Tree Lifter. Of all these days the closest one.
 */
function findDay(): Day {
  let best: Day | null = null;
  for (let seed = 1; seed <= DAYS; seed++) {
    const day = begin(seed, own);
    const ids = day.rounds.map(({ rival }) => rival);
    const last = RIVALS.find(({ id }) => id === ids[PLAYED])!;
    if (ids.includes(TWIN) || last.robotId !== 'tree-lifter' || last.skill !== 'regular') continue;
    for (const played of ways(ids.slice(0, PLAYED))) {
      const now = withResults(day, played);
      const [mine, other] = [rowOf(now, null), rowOf(now, last.id)];
      const isClimbing = mine.place < rowOf(withResults(day, played.slice(0, -1)), null).place;
      if (!isClimbing || Math.max(mine.place, other.place) > 2) continue;
      const gap = Math.abs(mine.sum - other.sum);
      if (gap < (best?.gap ?? Infinity)) best = { day, played, gap };
    }
  }
  if (!best) throw new Error('In the match book there is no day like the one of the trailer');
  return best;
}

let found: Day | null = null;
/** The day of the trailer after so many of its matches. */
export function dayAfter(matches: number): Tournament {
  const { day, played } = (found ??= findDay());
  return withResults(day, played.slice(0, matches));
}
