/**
 * Matches that the teams really played against each other. `npm run measure:tournament` plays them and
 * writes the file; nobody types a number in. Every entry can be played again: it names both teams and
 * the seed.
 */
import data from './match-book.json' with { type: 'json' };
import type { Rival } from './rivals';

export interface BookedMatch {
  /** Ids of the two teams. The first one was red. */
  readonly teams: readonly [string, string];
  /** The nursery, and what the drivers do by chance. */
  readonly seed: number;
  /** In the order of the teams, with trees worth 140 points. */
  readonly points: readonly [number, number];
  readonly trees: readonly [number, number];
}

export interface MatchBook {
  /** Played only to try out the tool: too few matches, or bots that still change. Never in a release. */
  readonly isTrial: boolean;
  /** The version of the project that played, as git names it. */
  readonly commit: string;
  /** Who the teams were then. */
  readonly teams: readonly Pick<Rival, 'id' | 'robotId' | 'skill'>[];
  readonly matches: readonly BookedMatch[];
}

export const MATCH_BOOK = data as unknown as MatchBook;

/** All matches between these two, with their points in this order. */
export function matchesOf(
  { matches }: Pick<MatchBook, 'matches'>,
  one: string,
  other: string,
): readonly BookedMatch[] {
  return matches.flatMap((match) => {
    const { teams, points, trees } = match;
    if (teams[0] === one && teams[1] === other) return match;
    if (teams[0] !== other || teams[1] !== one) return [];
    const turned = <T>([first, second]: readonly [T, T]): readonly [T, T] => [second, first];
    return { ...match, teams: turned(teams), points: turned(points), trees: turned(trees) };
  });
}
