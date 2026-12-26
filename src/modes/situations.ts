/** Which situation of a drill comes next, and how many stars each one has brought. */
import type { BestRun, Course, Stars } from '../progress';
import type { Situations } from './drill';

type Played = Omit<Course, 'situation'>;
type Run = Course & Pick<BestRun, 'mostStars'>;

/** The most stars in every prepared situation, with this robot at any speed or only at this one. */
export const situationStars = (
  { prepared }: Situations,
  runs: readonly Run[],
  { modeId, robotId, pace }: Pick<Played, 'modeId' | 'robotId'> & Partial<Played>,
): readonly Stars[] =>
  prepared.map(({ id }) =>
    runs
      .filter(
        (run) =>
          run.modeId === modeId &&
          run.robotId === robotId &&
          run.situation === id &&
          (pace === undefined || run.pace === pace),
      )
      .reduce<Stars>((most, { mostStars }) => (mostStars > most ? mostStars : most), 0),
  );

/**
 * The seed of the prepared situation with the fewest stars, the first one of several. `after` was
 * played just now and does not come again at once. Null when all others have three stars: then it is
 * time for a new one.
 */
export function nextSituation(
  situations: Situations,
  runs: readonly Run[],
  played: Played,
  after?: number,
): number | null {
  const stars = situationStars(situations, runs, played);
  const open = situations.prepared
    .map(({ seed }, index) => ({ seed, stars: stars[index]! }))
    .filter(({ seed, stars }) => seed !== after && stars < 3);
  if (open.length === 0) return null;
  return open.reduce((least, one) => (one.stars < least.stars ? one : least)).seed;
}
