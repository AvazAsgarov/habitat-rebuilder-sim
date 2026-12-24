/**
 * Says when the points of a team have really changed. The present score trembles: for a tenth of a
 * second an opening claw still touches a block, or a fallen cone bounces against a tree. So a change
 * counts here once it has lasted, and everything that happens to one stack in that time is one
 * change: a finished tree is one piece of news, and so is a tree that falls over.
 *
 * What it shows is late, but never made up: always a whole count of the referee, because a block
 * that lands against the wall must not show its 10 points without the 20 that the wall costs.
 */
import type { RuleEvent, TeamScore } from '../rules/types';
import { CONTAINER_SPOTS } from '../spec/field';
import type { Moment } from './types';

/** Seconds that a change has to last. Falling takes a moment, and a claw may brush a good tree. */
const GAIN_LASTS = 0.25;
const LOSS_LASTS = 0.5;
/** Forgives rounding when times are compared. */
const SMALL = 1e-6;

/** Everything that counts at one place: a whole stack, or one penalty. */
type Items = readonly RuleEvent[];
type Places = ReadonlyMap<string, Items>;

interface Count {
  readonly score: TeamScore;
  readonly places: Places;
  readonly time: number;
}

/** When something happened: `now` runs on after the end, `time` is what the match clock shows. */
export interface Clock {
  readonly now: number;
  readonly time: number;
}

export class SettledScore {
  /** The count of the last news. */
  private shown: Count;
  /** Places that are different from it, and since when they are as they are. */
  private changing = new Map<string, { readonly items: Items; readonly since: number }>();
  /** The latest counts, as far back as a change may have to wait. */
  private counts: Count[] = [];

  constructor(first: TeamScore) {
    this.shown = { score: first, places: placesOf(first), time: -Infinity };
  }

  get score(): TeamScore {
    return this.shown.score;
  }

  /** Shows the present score. With `atOnce`, no change waits: after a penalty and at the very end. */
  update(score: TeamScore, { now, time }: Clock, atOnce = false): Moment[] {
    const present: Count = { score, places: placesOf(score), time: now };
    this.counts = this.counts.filter((count) => now - count.time <= LOSS_LASTS + SMALL);
    this.counts.push(present);
    this.follow(present);
    // The same points, but a loose piece may have been pushed to another spot.
    if (this.changing.size === 0) this.shown = present;
    const next = atOnce ? present : this.settled(now);
    if (!next) return [];
    const changes = changesBetween(this.shown.places, next.places);
    this.shown = next;
    this.follow(present);
    return changes.map(([before, after]) => momentOf(score, before, after, time));
  }

  /** Notes since when each place is different from what is shown. */
  private follow({ places, time }: Count): void {
    const changing: typeof this.changing = new Map();
    for (const [place] of differences(this.shown.places, places)) {
      const items = places.get(place) ?? [];
      const known = this.changing.get(place);
      changing.set(place, known && isSame(known.items, items) ? known : { items, since: time });
    }
    this.changing = changing;
  }

  /**
   * The count to show when a change has lasted long enough, or null. It is the one since that change
   * in which the least else is different: what began before is part of it, what trembles is not.
   */
  private settled(now: number): Count | null {
    const { places } = this.shown;
    const due = [...this.changing].filter(([place, { items, since }]) => {
      const isGain = pointsOf(items) > pointsOf(places.get(place) ?? []);
      return now - since >= (isGain ? GAIN_LASTS : LOSS_LASTS) - SMALL;
    });
    if (due.length === 0) return null;
    const since = Math.max(...due.map(([, change]) => change.since));
    const others = (count: Count): number => differences(places, count.places).length;
    return this.counts
      .filter((count) => count.time >= since)
      .reduce((best, count) => (others(count) <= others(best) ? count : best));
  }
}

const differences = (before: Places, after: Places): [string, Items, Items][] =>
  [...new Set([...before.keys(), ...after.keys()])]
    .map((place): [string, Items, Items] => [
      place,
      before.get(place) ?? [],
      after.get(place) ?? [],
    ])
    .filter(([, one, other]) => !isSame(one, other));

/**
 * What happened between two counts, one entry for each piece of news. Only two stacks in a container
 * earn points. When a better one takes the place of another, that is one change, and none at all
 * when both are worth the same.
 */
function changesBetween(before: Places, after: Places): [Items, Items][] {
  const all = differences(before, after).map(([, old, now]): [Items, Items] => [old, now]);
  const isGone = ([old, now]: [Items, Items]): boolean => isStack(old) && now.length === 0;
  const gone = all.filter(isGone);
  const changes = all.filter((change) => !isGone(change));
  for (const change of changes) {
    const [old, now] = change;
    if (old.length > 0 || !isStack(now)) continue;
    const replaced = gone.findIndex(([stack]) => containerOf(stack) === containerOf(now));
    if (replaced >= 0) change[0] = gone.splice(replaced, 1)[0]![0];
  }
  return [...changes, ...gone].filter(([old, now]) => pointsOf(old) !== pointsOf(now));
}

const isStack = (items: Items): boolean => pointsOf(items) > 0;

/** The items of one stack follow each other in the score, with its first block in front. */
function placesOf({ items }: TeamScore): Map<string, Items> {
  const places = new Map<string, RuleEvent[]>();
  let stack: RuleEvent[] = [];
  for (const item of items) {
    if (item.rule === 'S-BLOCK1') stack = [];
    const place = item.points > 0 ? stack : [];
    place.push(item);
    if (place.length === 1) places.set(nameOf(item), place);
  }
  return places;
}

/** The container next to a stack. */
function containerOf([first]: Items): number {
  const distances = CONTAINER_SPOTS.map(({ position }) => Math.abs(position[0] - first!.at[0]));
  return distances.indexOf(Math.min(...distances));
}

const nameOf = ({ rule, pieces }: RuleEvent): string => `${rule} ${pieces.join()}`;

const isSame = (one: Items, other: Items): boolean =>
  one.length === other.length && one.every((item, i) => nameOf(item) === nameOf(other[i]!));

const without = (items: Items, others: Items): Items =>
  items.filter((item) => !others.some((other) => nameOf(other) === nameOf(item)));

const pointsOf = (items: Items): number => items.reduce((sum, { points }) => sum + points, 0);

function momentOf({ team }: TeamScore, before: Items, now: Items, time: number): Moment {
  const points = pointsOf(now) - pointsOf(before);
  const changed = [...without(now, before), ...without(before, now)];
  // The piece on top is the one that was just placed, or the first one to fall.
  const top = changed.reduce((best, item) => (item.at[1] >= best.at[1] ? item : best));
  return {
    kind: points > 0 ? 'gain' : 'loss',
    team,
    points,
    // A cone only counts on a whole tree. This way the 90-point tree is a finished tree as well.
    rule: changed.some(({ rule }) => rule === 'S-CONE') ? 'S-TREE' : top.rule,
    at: top.at,
    time,
  };
}
