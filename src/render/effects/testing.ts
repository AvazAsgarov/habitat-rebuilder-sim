/** Helpers for the tests of this folder. */
import { Group } from 'three';
import type { Moment } from '../../modes/types';
import type { Sign, SignPainter, Stand, Target } from './labels';
import type { Box, Size } from './layout';
import type { Effect } from './plan';

export const moment = (change: Partial<Moment> = {}): Moment => ({
  kind: 'gain',
  team: 'blue',
  points: 10,
  rule: 'S-BLOCK1',
  at: [-1, 0.1, -1.5],
  pieces: [],
  time: 20,
  since: 20,
  ...change,
});

/** An own gain, unless `change` says something else. */
export const effect = (points: number, x = 0, change: Partial<Effect> = {}): Effect => ({
  kind: points > 0 ? 'gain' : 'loss',
  team: change.own === false ? 'red' : 'blue',
  own: true,
  points,
  at: [x, 0, 0],
  ...change,
});

export interface Drawn extends Sign, Stand, Box {
  readonly target: Target | undefined;
}

/** Notes what it is asked to draw. */
export class Recorder implements SignPainter {
  readonly mesh = new Group();
  drawn: Drawn[] = [];
  marks: Stand[] = [];
  counts: (Stand & { text: string; isLast: boolean; target?: Target | undefined })[] = [];
  stakes: (Stand & { points: number; count: number })[] = [];
  numbers: (Stand & { mm: string; isTight: boolean; target: Target | undefined })[] = [];

  extent({ text }: Sign, height: number): Size {
    return { halfWidth: text.length * 0.25 * height, halfHeight: 0.5 * height };
  }
  begin(): void {
    this.drawn = [];
    this.marks = [];
    this.numbers = [];
    this.counts = [];
    this.stakes = [];
  }
  sign(sign: Sign, stand: Stand, target?: Target): void {
    if (sign.text !== '+0') {
      this.drawn.push({ ...sign, ...stand, ...this.extent(sign, stand.height), target });
    }
  }
  mark(_: unknown, stand: Stand): void {
    this.marks.push(stand);
  }
  number(mm: string, stand: Stand, isTight: boolean, target?: Target): void {
    this.numbers.push({ mm, isTight, target, ...stand });
  }
  stake(points: number, count: number, stand: Stand): void {
    this.stakes.push({ points, count, ...stand });
  }
  stakeExtent(points: number, count: number, height: number): Size {
    return this.extent({ text: count > 1 ? `${count} x ${points}` : `${points}` } as Sign, height);
  }
  count(text: string, stand: Stand, isLast: boolean, target?: Target): void {
    this.counts.push({ text, isLast, target, ...stand });
  }
  numberExtent(mm: string, height: number): Size {
    return this.extent({ text: mm } as Sign, height);
  }
  end(): void {}
  dispose(): void {}
}
