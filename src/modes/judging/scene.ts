/** The scene of the recording that shows what somebody did wrong. */
import type { Clip } from '../clips';
import type { Violation } from './calls';
import { END_RULES } from './final';

/** A penalty and its scene are not decided in exactly the same step. In seconds. */
const NEAR = 0.1;

/** All of a kind in the picture of the end are one scene, and it stands still at the end. */
export function sceneOf({ rule, team, time }: Violation, clips: readonly Clip[]): Clip | null {
  const same = clips.filter(
    (clip) => clip.kind === 'penalty' && clip.rule === rule && clip.team === team,
  );
  const [first, ...others] = same;
  if (!first) return null;
  if (!(END_RULES as readonly string[]).includes(rule)) {
    return same.find((clip) => clip.first - NEAR < time && time < clip.time + NEAR) ?? null;
  }
  const all = others.reduce(
    (one, other) => ({
      ...one,
      points: one.points + other.points,
      count: one.count + other.count,
      pieces: [...one.pieces, ...other.pieces],
    }),
    first,
  );
  return { ...all, time, first: time, from: time, to: time };
}
