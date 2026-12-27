/**
 * Work that can stop after every small step, for everything large that is built while somebody uses
 * the menu: the field, the robots, the hands and the people in the hall. So no click and no picture
 * has to wait for it.
 */
import { portions } from './breathe';

export type Steps<Result> = Generator<undefined, Result, undefined>;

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
export function allAtOnce<Result>(steps: Steps<Result>): Result {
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
