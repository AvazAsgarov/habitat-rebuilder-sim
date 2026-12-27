/**
 * Decides what the picture shows for a moment of a match. The scoreboard, the cards with the rules
 * and the clock belong to the screens. Here is only what happens at a place on the field.
 */
import type { Moment } from '../../modes/types';
import type { Vec3 } from '../../shared/math';
import type { Team } from '../../spec/field';

export type EffectKind =
  /** A placed piece. */
  | 'gain'
  /** A finished tree: the one big event. */
  | 'tree'
  /** Points that are taken away as long as something lies wrong, such as a fallen tree. */
  | 'loss'
  /** Such a loss is gone again. Nobody earns points by dropping a piece and picking it up. */
  | 'undone'
  /** A penalty during play, which stays. */
  | 'penalty';

export interface Effect {
  readonly kind: EffectKind;
  readonly team: Team;
  /** The player's own effects are a little stronger. */
  readonly own: boolean;
  /** How the score changes: negative for a loss or a penalty. */
  readonly points: number;
  readonly at: Vec3;
}

/** Null for a moment without points or without a place. */
export function effectOf({ kind, team, points, rule, at }: Moment, player: Team): Effect | null {
  if (!at || points === 0) return null;
  const effect = { team, own: team === player, points, at };
  if (kind === 'penalty' || kind === 'loss') return { ...effect, kind };
  if (kind !== 'gain') return null;
  if (rule === 'S-TREE') return { ...effect, kind: 'tree' };
  return { ...effect, kind: rule?.startsWith('P-') ? 'undone' : 'gain' };
}

/** An undone loss shows the points of the loss, struck through. Never a plus: nothing was earned. */
export const textOf = ({ kind, points }: Pick<Effect, 'kind' | 'points'>): string =>
  signed(kind === 'undone' ? -Math.abs(points) : points);

export const signed = (points: number): string => (points > 0 ? '+' : '\u2212') + Math.abs(points);

/** What comes first when there is no room for all. */
export function weightOf({ kind, own, points }: Effect): number {
  const share = kind === 'undone' ? 0.25 : points < 0 ? 2 : 1;
  // The player's own news always goes before the opponent's.
  return Math.abs(points) * share + (own ? 10_000 : 0);
}

/** Height of the text next to that of 25 points. More points are always larger. */
export const sizeOf = (points: number): number =>
  Math.min(1.7, 0.8 + 0.6 * Math.log10(Math.max(1, Math.abs(points) / 10)));
