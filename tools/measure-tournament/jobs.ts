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
