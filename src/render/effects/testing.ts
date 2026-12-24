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
  time: 20,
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

  extent({ text }: Sign, height: number): Size {
    return { halfWidth: text.length * 0.25 * height, halfHeight: 0.5 * height };
  }
  begin(): void {
    this.drawn = [];
    this.marks = [];
  }
  sign(sign: Sign, stand: Stand, target?: Target): void {
    if (sign.text !== '+0') {
      this.drawn.push({ ...sign, ...stand, ...this.extent(sign, stand.height), target });
    }
  }
  mark(_: unknown, stand: Stand): void {
    this.marks.push(stand);
  }
  end(): void {}
  dispose(): void {}
}
