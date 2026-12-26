/** What one person in the hall does: stands, now and then looks elsewhere, and enjoys a tree. */
import { clamp, wrapAngle, type Vec3 } from '../../../shared/math';
import { createRandom, type Random } from '../../../shared/random';
import { Follow } from '../../follow';

export interface Place {
  readonly at: Vec3;
  readonly facing: number;
  /** How far the arms can go up, in radians. 0 for full hands. */
  readonly reach: number;
  readonly isSeated: boolean;
}

/** Nobody turns the head farther than this, in radians. */
const NECK = 1;
/** Seconds between two looks, and between two steps from one leg to the other. */
const LOOKS = [3, 9] as const;
const STEPS = [7, 22] as const;
const SWAY = 0.022;

export class Mind {
  private readonly random: Random;
  private readonly neck = new Follow(0.7, 0);
  private readonly hips = new Follow(1.6, 0);
  private readonly arms = new Follow(0.32, 0);
  private look = 0;
  private lean = 0;
  private nextLook: number;
  private nextStep: number;
  /** Seconds until the joy begins, and until it ends. */
  private joy: { wait: number; left: number; readonly lift: number; readonly hop: number } | null =
    null;
  private readonly move: [sway: number, turn: number, arms: number, height: number] = [0, 0, 0, 0];

  constructor(
    private readonly place: Place,
    seed: number,
  ) {
    this.random = createRandom(seed);
    this.nextLook = this.between([0, LOOKS[1]]);
    this.nextStep = this.between([0, STEPS[1]]);
  }

  update(seconds: number, focus: Vec3 | null): readonly [number, number, number, number] {
    const { place, move, random } = this;
    this.nextLook -= seconds;
    if (this.nextLook <= 0) {
      this.nextLook = this.between(LOOKS);
      this.look = random() < 0.16 ? (random() - 0.5) * 2 * NECK : this.wayTo(focus);
    }
    this.nextStep -= seconds;
    if (this.nextStep <= 0 && !place.isSeated) {
      this.nextStep = this.between(STEPS);
      this.lean = (random() - 0.5) * 2 * SWAY;
    }
    const { joy } = this;
    let [lift, hop] = [0, 0];
    if (joy) {
      joy.wait -= seconds;
      if (joy.wait <= 0) {
        joy.left -= seconds;
        lift = joy.lift;
        hop = joy.hop * Math.abs(Math.sin(-joy.wait * 6.5)) * clamp(joy.left * 2, 0, 1);
      }
      if (joy.left <= 0) this.joy = null;
    }
    move[0] = this.hips.update(this.lean, seconds);
    move[1] = this.neck.update(this.look, seconds);
    move[2] = this.arms.update(lift, seconds);
    move[3] = hop;
    return move;
  }

  cheer(strength: number): void {
    const { random, place } = this;
    // The same numbers are drawn for everybody, so nobody's next look depends on somebody's joy.
    const [doubt, wait, long, high, jump] = [random(), random(), random(), random(), random()];
    if (doubt > strength || this.joy) return;
    this.joy = {
      wait: 0.1 + 0.6 * wait,
      left: 0.9 + 1.1 * long,
      lift: place.reach * (0.8 + 0.2 * high),
      hop: !place.isSeated && jump < 0.35 ? 0.055 : 0,
    };
  }

  private wayTo(focus: Vec3 | null): number {
    const { at, facing } = this.place;
    const [x, z] = focus ? [focus[0], focus[2]] : [0, 0];
    return clamp(wrapAngle(Math.atan2(x - at[0], z - at[2]) - facing), -NECK, NECK);
  }

  private between([low, high]: readonly [number, number]): number {
    return low + (high - low) * this.random();
  }
}
