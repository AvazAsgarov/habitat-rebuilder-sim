/** How hard the drive motors of a robot work, from 0 to 1. */
import { clamp } from '../../shared/math';
import { DRIVE_TRAIN } from '../gears';
import type { RobotNoise } from './robot-ears';

/**
 * Ampere at which a robot sounds as strained as it can. Its two drive motors take 17 A when they
 * stand still under full power, but then nothing turns that could be heard.
 */
const STRAINED = 11;
/**
 * Turns a second that a wheel gains in one second under full power: a robot of 6 kg starts with
 * about 3.5 m/s2.
 */
const FASTEST_START = 12.4;
/** Seconds in which the load follows. A single picture says little. */
const FOLLOWS = 0.05;

export class LoadEar {
  private left = 0;
  private right = 0;
  private load = 0;

  forget(): void {
    this.left = this.right = this.load = 0;
  }

  /**
   * `current`: what the battery gives, where somebody has measured it. Of the bot's robot nobody
   * tells, so its load is what its wheels gain in speed.
   */
  hear({ left, right }: RobotNoise, dt: number, current?: number): number {
    if (!(dt > 0)) return this.load;
    const gains = Math.max(gain(this.left, left), gain(this.right, right)) / dt;
    [this.left, this.right] = [left, right];
    const speed = Math.max(Math.abs(left), Math.abs(right)) / DRIVE_TRAIN.full;
    const now = current === undefined ? gains / FASTEST_START + 0.12 * speed : current / STRAINED;
    this.load += (clamp(now, 0, 1) - this.load) * Math.min(1, dt / FOLLOWS);
    return this.load;
  }
}

const gain = (before: number, now: number): number => Math.max(0, Math.abs(now) - Math.abs(before));
