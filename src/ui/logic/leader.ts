import type { Scores } from '../../modes/types';
import type { Team } from '../../spec/field';

/** The team in front, or null when nobody is. */
export function leaderOf({ blue, red }: Scores): Team | null {
  const lead = (blue?.total ?? 0) - (red?.total ?? 0);
  return lead === 0 ? null : lead > 0 ? 'blue' : 'red';
}
