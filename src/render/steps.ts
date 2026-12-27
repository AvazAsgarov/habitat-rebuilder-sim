/**
 * Work that can stop after every small step. The menu does a few steps after each picture, so that
 * a hall full of people never makes a picture late.
 */
import { portions } from './breathe';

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

/** Does all of it at once, for whoever cannot wait. */
export function finish<Result>(steps: Steps<Result>): Result {
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
  }
}

/** Does all of it, and lets the page draw and answer in between. */
export async function inPortions<Result>(steps: Steps<Result>): Promise<Result> {
  for (const rest = portions(); ; await rest()) {
    const { done, value } = steps.next();
    if (done) return value;
  }
}
