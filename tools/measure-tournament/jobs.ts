/** Which matches to play, and how the book with their results is written. */
import { RIVALS } from '../../src/modes/tournament/rivals';
import type { BookedMatch, MatchBook } from '../../src/modes/tournament/match-book';
import type { TournamentJob } from './match';

/** Fewer matches between two teams, and every tournament would tell the same story. */
export const ENOUGH = 6;

/**
 * Every two teams of the list, `matches` times. The first of the two is red, so they change sides
 * from match to match: neither colour can help a team.
 */
export const jobsFor = (matches: number): TournamentJob[] =>
  Array.from({ length: matches }, (_, i) => i + 1).flatMap((seed) =>
    RIVALS.flatMap(({ id }, i) =>
      RIVALS.slice(i + 1).map((other): TournamentJob => ({
        teams: seed % 2 ? [id, other.id] : [other.id, id],
        seed,
      })),
    ),
  );

/** Such as 2/3: the second third of them. */
export function partOf<T>(all: readonly T[], part: string): T[] {
  const [number = NaN, parts = NaN] = part.split('/').map(Number);
  if (!(number >= 1 && number <= parts)) throw new Error(`There is no part ${part}. Try 1/3`);
  return all.filter((_, i) => i % parts === number - 1);
}

/** In the order in which they were asked for, whichever computer was the first one. */
export function bookOf(
  played: readonly BookedMatch[],
  { commit, isTrial }: Pick<MatchBook, 'commit' | 'isTrial'>,
): MatchBook {
  const key = ({ teams, seed }: TournamentJob): string => `${teams.join()} ${seed}`;
  const matches = new Map(played.map((match) => [key(match), match]));
  const perPair = Math.max(...played.map(({ seed }) => seed));
  const jobs = jobsFor(perPair);
  const missing = jobs.filter((job) => !matches.has(key(job)));
  if (missing.length > 0) throw new Error(`These were not played: ${missing.map(key).join('; ')}`);
  return {
    isTrial: isTrial || perPair < ENOUGH,
    commit,
    teams: RIVALS.map(({ id, robotId, skill }) => ({ id, robotId, skill })),
    matches: jobs.map((job) => matches.get(key(job))!),
  };
}
