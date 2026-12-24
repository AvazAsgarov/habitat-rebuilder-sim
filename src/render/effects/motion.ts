/** How the points move and fade. All of it is a pure function of the age, so it can be tested. */
import { clamp } from '../../shared/math';
import { LASTS, type EffectKind } from './plan';

export interface Stance {
  /** Way up since the beginning, in heights of the text. Losses sink. */
  readonly rise: number;
  readonly scale: number;
  /** 0 invisible, 1 solid. */
  readonly strength: number;
}

/** Height of the text next to that of a placed piece. */
export const SIZE: Record<EffectKind, number> = {
  gain: 1,
  tree: 1.5,
  back: 0.75,
  loss: 0.8,
  penalty: 0.85,
};
const RISE: Record<EffectKind, number> = {
  gain: 1.3,
  tree: 1.1,
  back: 0.7,
  loss: -0.7,
  penalty: 0,
};
/** Size at the very beginning: points pop up, a penalty comes down like a stamp. */
const START: Record<EffectKind, number> = { gain: 0.5, tree: 0.4, back: 1, loss: 1, penalty: 1.4 };
/** Seconds until the full size is reached. */
const POP = 0.16;

const easeOut = (t: number): number => 1 - (1 - t) ** 3;
/** Goes a little too far and comes back. */
const spring = (t: number): number => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

/** With `calm` nothing flies or grows. It only appears and fades. */
export function stanceAt(kind: EffectKind, age: number, calm: boolean): Stance {
  const t = clamp(age / LASTS[kind], 0, 1);
  const appear = clamp(age / (calm ? 0.2 : 0.07), 0, 1);
  const fade = clamp((1 - t) / 0.3, 0, 1);
  const strength = appear * fade;
  if (calm) return { rise: 0, scale: 1, strength };
  const from = START[kind];
  const pop = clamp(age / POP, 0, 1);
  const scale = from + (1 - from) * (from < 1 ? spring(pop) : easeOut(pop));
  return { rise: RISE[kind] * easeOut(t), scale, strength };
}
