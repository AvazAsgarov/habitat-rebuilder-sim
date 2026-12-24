/**
 * Says when the points of a team have really changed. The present score trembles: for a tenth of a
 * second an opening claw still touches a block, or a fallen cone bounces against a tree. So a change
 * counts here once it has lasted, and everything that happens to one stack in that time is one
 * change: a finished tree is one piece of news, and so is a tree that falls over.
 */
import type { RuleEvent, TeamScore } from '../rules/types';
import type { Moment } from './types';

/** Seconds that a change has to last. Falling takes a moment, and a claw may brush a good tree. */
const GAIN_LASTS = 0.25;
const LOSS_LASTS = 0.5;
/** Forgives rounding when times are compared. */
const SMALL = 1e-6;

/** Everything that counts at one place: a whole stack, or one penalty. */
type Items = readonly RuleEvent[];

export class SettledScore {
  /** The score as of the last news. Penalties during play are never in doubt and count at once. */
  score: TeamScore;
  /** The state of the last news, place by place. */
  private readonly known: Map<string, Items>;
  private readonly changing = new Map<string, { readonly now: Items; readonly since: number }>();

  constructor(first: TeamScore) {
    this.known = placesOf(first);
    this.score = first;
  }

  /** Shows the present score. With `final`, nothing can change any more and every change counts. */
  update(score: TeamScore, time: number, final = false): Moment[] {
    const present = placesOf(score);
    const news: Moment[] = [];
    const places = [...this.known.keys(), ...this.changing.keys(), ...present.keys()];
    for (const place of new Set(places)) {
      const before = this.known.get(place) ?? [];
      const now = present.get(place) ?? [];
      if (isSame(before, now)) {
        this.changing.delete(place);
        // The same points, but a loose piece may have been pushed to another spot.
        if (now.length > 0) this.known.set(place, now);
        continue;
      }
      const change = pointsOf(now) - pointsOf(before);
      const since = this.lastChange(place, now, time);
      const wait = change > 0 ? GAIN_LASTS : LOSS_LASTS;
      if (!final && time - since < wait - SMALL) continue;
      this.changing.delete(place);
      if (now.length > 0) this.known.set(place, now);
      else this.known.delete(place);
      if (change !== 0) news.push(momentOf(score, before, now, change, time));
    }
    this.score = final ? score : addUp(score, [...this.known.values()].flat());
    return news;
  }

  private lastChange(place: string, now: Items, time: number): number {
    const change = this.changing.get(place);
    if (change && isSame(change.now, now)) return change.since;
    this.changing.set(place, { now, since: time });
    return time;
  }
}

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

function addUp({ team, playPenalties }: TeamScore, items: Items): TeamScore {
  const earned = pointsOf(items.filter(({ points }) => points > 0));
  const endPenalties = pointsOf(items) - earned;
  const total = earned + endPenalties + playPenalties;
  const trees = items.filter(({ rule }) => rule === 'S-CONE').length;
  return { team, earned, endPenalties, playPenalties, total, trees, items };
}

const nameOf = ({ rule, pieces }: RuleEvent): string => `${rule} ${pieces.join()}`;

const isSame = (one: Items, other: Items): boolean =>
  one.length === other.length && one.every((item, i) => nameOf(item) === nameOf(other[i]!));

const without = (items: Items, others: Items): Items =>
  items.filter((item) => !others.some((other) => nameOf(other) === nameOf(item)));

const pointsOf = (items: Items): number => items.reduce((sum, { points }) => sum + points, 0);

function momentOf(
  { team }: TeamScore,
  before: Items,
  now: Items,
  points: number,
  time: number,
): Moment {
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
