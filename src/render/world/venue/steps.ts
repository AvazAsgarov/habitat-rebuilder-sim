/**
 * Work that can stop after every small step. The menu does a few steps after each picture, so that
 * a hall full of people never makes a picture late.
 */
export type Steps<Result> = Generator<undefined, Result, undefined>;

/** Points that get their soft shade in one step. */
export const POINTS = 250;

/** Goes on for about this many milliseconds. The result, or null when there is more to do. */
export function goOn<Result>(steps: Steps<Result>, ms: number): Result | null {
  const end = performance.now() + ms;
  do {
    const { done, value } = steps.next();
    if (done) return value;
  } while (performance.now() < end);
  return null;
}
