/**
 * Decides what the picture shows for the moments of a match, and when. The scoreboard, the cards and
 * the clock belong to the screens. Here is only what happens at a place on the field.
 */
import type { Moment } from '../../modes/types';
import type { Vec3 } from '../../shared/math';
import type { Team } from '../../spec/field';

export type EffectKind =
  /** A placed piece. */
  | 'gain'
  /** A finished tree: the one big event. */
  | 'tree'
  /** Points that come back because a mistake was tidied up. */
  | 'back'
  | 'loss'
  | 'penalty';

export interface Effect {
  readonly kind: EffectKind;
  readonly team: Team;
  /** The player's own effects are a little stronger. */
  readonly own: boolean;
  readonly text: string;
  readonly at: Vec3;
}

export interface Running extends Effect {
  /** Seconds since it began. */
  age: number;
  /** Its number among the ones on screen, from 0 to MOST_SHOWN - 1. */
  readonly slot: number;
  /** Effects at the same place stand on top of each other, 0 at the bottom. */
  readonly level: number;
}

/** More than this at once cannot be read, and would cover the field. */
export const MOST_SHOWN = 4;
/** Seconds from the beginning to the end. */
export const LASTS: Record<EffectKind, number> = {
  gain: 0.9,
  tree: 1,
  back: 0.7,
  loss: 0.8,
  penalty: 0.95,
};
/** News that waited longer than this many seconds is old. The scoreboard has it anyway. */
const FRESH = 0.7;
/** Closer than this in metres, two effects would cover each other. */
const NEAR = 0.22;

/** Which effect comes first when there is no room for all. */
const RANK: Record<EffectKind, number> = { tree: 4, penalty: 3, gain: 2, loss: 1, back: 0 };
const rank = ({ kind, own }: Effect): number => RANK[kind] + (own ? 5 : 0);

/** Null for a moment without points or without a place. */
export function effectOf({ kind, team, points, rule, at }: Moment, player: Team): Effect | null {
  if (!at || points === 0) return null;
  const sign = points > 0 ? '+' : '\u2212';
  const effect = { team, own: team === player, text: sign + Math.abs(points), at };
  if (kind === 'penalty' || kind === 'loss') return { ...effect, kind };
  if (kind !== 'gain') return null;
  if (rule === 'S-TREE') return { ...effect, kind: 'tree' };
  return { ...effect, kind: rule?.startsWith('P-') ? 'back' : 'gain' };
}

export class EffectQueue {
  private shown: Running[] = [];
  private waiting: { readonly effect: Effect; waited: number }[] = [];

  get running(): readonly Running[] {
    return this.shown;
  }

  get isEmpty(): boolean {
    return this.shown.length === 0 && this.waiting.length === 0;
  }

  add(effects: readonly Effect[]): void {
    for (const effect of effects) this.waiting.push({ effect, waited: 0 });
    // Stable: of two that matter the same, the older one goes first.
    this.waiting.sort((a, b) => rank(b.effect) - rank(a.effect));
    this.fill();
  }

  update(seconds: number): void {
    if (this.isEmpty) return;
    for (const effect of this.shown) effect.age += seconds;
    for (const news of this.waiting) news.waited += seconds;
    this.shown = this.shown.filter(({ kind, age }) => age < LASTS[kind]);
    this.waiting = this.waiting.filter(({ waited }) => waited <= FRESH);
    this.fill();
  }

  clear(): void {
    this.shown = [];
    this.waiting = [];
  }

  private fill(): void {
    while (this.shown.length < MOST_SHOWN && this.waiting.length > 0) {
      const { effect } = this.waiting.shift()!;
      const near = this.shown.filter(({ at }) => distance(at, effect.at) < NEAR);
      this.shown.push({
        ...effect,
        age: 0,
        slot: firstFree(this.shown.map(({ slot }) => slot)),
        level: firstFree(near.map(({ level }) => level)),
      });
    }
  }
}

function firstFree(taken: readonly number[]): number {
  let number = 0;
  while (taken.includes(number)) number++;
  return number;
}

const distance = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[2] - b[2]);
