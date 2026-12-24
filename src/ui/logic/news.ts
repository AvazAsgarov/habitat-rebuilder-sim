/**
 * Which news the match display shows next. One at a time: a student who drives can read one thing,
 * not three. What has to wait too long is not news any more.
 */
export type NewsKind = 'own-penalty' | 'last-seconds' | 'lead' | 'bot-penalty';

export interface News<T = unknown> {
  readonly kind: NewsKind;
  readonly content: T;
}

/** The more it helps the player now, the higher. */
const WEIGHT: Record<NewsKind, number> = {
  'own-penalty': 4,
  'last-seconds': 3,
  lead: 2,
  'bot-penalty': 1,
};
const SHOW_MS: Record<NewsKind, number> = {
  'own-penalty': 4500,
  'last-seconds': 3000,
  lead: 3000,
  'bot-penalty': 3000,
};
/** Enough to read a card when others are waiting. */
const HURRY_MS = 2000;
export const MOST_WAITING = 3;

/** The list of waiting news with one more in it: heavy ones first, then in the order they came. */
export function queueUp<T>(waiting: readonly News<T>[], next: News<T>): News<T>[] {
  // Only the present leader is news.
  const others =
    next.kind === 'lead' ? waiting.filter(({ kind }) => kind !== 'lead') : [...waiting];
  const at = others.findIndex(({ kind }) => WEIGHT[kind] < WEIGHT[next.kind]);
  others.splice(at < 0 ? others.length : at, 0, next);
  return others.slice(0, MOST_WAITING);
}

/** How long the one on display may stay, counted from its beginning. */
export const showTime = (kind: NewsKind, someoneWaits: boolean): number =>
  someoneWaits ? Math.min(HURRY_MS, SHOW_MS[kind]) : SHOW_MS[kind];
