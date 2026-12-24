/**
 * Which news the match display shows next. One at a time: a student who drives can read one thing,
 * not three. A step of the path that is done comes before everything else. Then what the player
 * lost, the costliest first.
 */
export type NewsKind = 'step' | 'own-loss' | 'last-seconds' | 'lead' | 'bot-penalty';

export interface News<T = unknown> {
  readonly kind: NewsKind;
  /** What it cost the player, negative. Other news cost nothing. */
  readonly points: number;
  readonly content: T;
}

/** The more it helps the player now, the higher. */
const WEIGHT: Record<NewsKind, number> = {
  step: 5,
  'own-loss': 4,
  'last-seconds': 3,
  lead: 2,
  'bot-penalty': 1,
};
const SHOW_MS: Record<NewsKind, number> = {
  step: 3000,
  'own-loss': 4500,
  'last-seconds': 3000,
  lead: 3000,
  'bot-penalty': 3000,
};
/** Enough to read a card when others are waiting. */
export const HURRY_MS = 2000;
export const MOST_WAITING = 3;

const isHeavier = (one: News, other: News): boolean =>
  WEIGHT[one.kind] > WEIGHT[other.kind] || (one.kind === other.kind && one.points < other.points);

/** The list of waiting news with one more in it: heavy ones first, then in the order they came. */
export function queueUp<T>(waiting: readonly News<T>[], next: News<T>): News<T>[] {
  // Only the present leader is news.
  const others =
    next.kind === 'lead' ? waiting.filter(({ kind }) => kind !== 'lead') : [...waiting];
  const at = others.findIndex((news) => isHeavier(next, news));
  others.splice(at < 0 ? others.length : at, 0, next);
  return others.slice(0, MOST_WAITING);
}

/** Whether news may push away what is on display. A new leader always does that to the old one. */
export const takesOver = (next: News, shown: News): boolean =>
  isHeavier(next, shown) || (next.kind === 'lead' && shown.kind === 'lead');

/** How long the one on display may stay, counted from its beginning. */
export const showTime = (kind: NewsKind, someoneWaits: boolean): number =>
  someoneWaits ? Math.min(HURRY_MS, SHOW_MS[kind]) : SHOW_MS[kind];
