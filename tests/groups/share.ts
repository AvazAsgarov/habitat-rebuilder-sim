/**
 * Shares the tests out to the machines of GitHub, so that each has about the same time to work.
 * The seconds are in `times.json`. They only make the groups equal: a test that is new or has another
 * name counts as a usual one, and is played all the same.
 */
export interface Times {
  /** Seconds of a test that is not in the list. */
  readonly usual: number;
  readonly slow: Readonly<Record<string, number>>;
}

export interface Shard {
  /** From 1 on. */
  readonly current: number;
  readonly total: number;
}

const secondsOf = ({ usual, slow }: Times, name: string): number => slow[name] ?? usual;

/** The slowest first, so that no short one waits for the end of a group. */
export function slowestFirst<T>(things: readonly T[], nameOf: (thing: T) => string, times: Times) {
  return things
    .map((thing) => ({ thing, name: nameOf(thing) }))
    .sort(
      (a, b) => secondsOf(times, b.name) - secondsOf(times, a.name) || (a.name < b.name ? -1 : 1),
    )
    .map(({ thing }) => thing);
}

/** One group. Every machine works out all of them and takes its own, so each thing is in exactly one. */
export function groupOf<T>(
  things: readonly T[],
  nameOf: (thing: T) => string,
  times: Times,
  { current, total }: Shard,
): T[] {
  const groups = Array.from({ length: total }, () => ({ seconds: 0, things: [] as T[] }));
  for (const thing of slowestFirst(things, nameOf, times)) {
    const shortest = groups.reduce((a, b) => (b.seconds < a.seconds ? b : a));
    shortest.seconds += secondsOf(times, nameOf(thing));
    shortest.things.push(thing);
  }
  return groups[current - 1]!.things;
}
