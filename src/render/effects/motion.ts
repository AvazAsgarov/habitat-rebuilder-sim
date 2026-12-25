/** How the signs move and fade. All of it is a pure function of the times, so it can be tested. */
import { clamp } from '../../shared/math';
import type { EffectKind } from './plan';
import type { Story } from './stories';

export interface Stance {
  /** Way up since the beginning, in heights of the text. Losses sink. */
  readonly rise: number;
  readonly scale: number;
  /** 0 invisible, 1 solid. */
  readonly strength: number;
}

const RISE: Record<EffectKind, number> = {
  gain: 1.1,
  tree: 0.8,
  undone: 0.4,
  loss: -0.6,
  penalty: 0,
};
/** Size at the very beginning: points pop up, bad news comes down like a stamp. */
const START: Record<EffectKind, number> = {
  gain: 0.5,
  tree: 0.4,
  undone: 1,
  loss: 1.3,
  penalty: 1.4,
};
/** Seconds until the full size and the full height are reached. */
const POP = 0.16;
const FLIGHT = 0.9;
const FADE = 0.27;
/** How much a number grows for a moment when it changes, and for how many seconds. */
const NUDGE = { size: 0.22, time: 0.2 } as const;

const easeOut = (t: number): number => 1 - (1 - t) ** 3;
/** Goes a little too far and comes back. */
const spring = (t: number): number => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

/** With `calm` nothing flies or grows. It only appears and fades. */
export function stanceAt(
  { kind, age, end, changed }: Pick<Story, 'kind' | 'age' | 'end' | 'changed'>,
  calm: boolean,
): Stance {
  const appear = clamp(age / (calm ? 0.2 : 0.07), 0, 1);
  const strength = appear * clamp((end - age) / FADE, 0, 1);
  if (calm) return { rise: 0, scale: 1, strength };
  const from = START[kind];
  const pop = clamp(age / POP, 0, 1);
  const nudge = changed > 0 ? clamp(1 - (age - changed) / NUDGE.time, 0, 1) ** 2 : 0;
  return {
    rise: RISE[kind] * easeOut(clamp(age / FLIGHT, 0, 1)),
    scale: from + (1 - from) * (from < 1 ? spring(pop) : easeOut(pop)) + NUDGE.size * nudge,
    strength,
  };
}
