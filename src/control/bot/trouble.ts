/** Notices when a movement does not work: something is in the way, or the robot is pushed. */
import { wrapAngle } from '../../shared/math';
import { degrees } from '../../spec/units';
import type { Player, Stand } from '../autopilot/player';
import type { PlayerInput } from '../types';
import { gapToRival } from './rival';

/**
 * Blocked: the other robot is in the way. Pushed: it leans on this one. Stuck: the motors run, but
 * the robot does not move.
 */
export type Trouble = 'blocked' | 'pushed' | 'stuck';

/** Closer than this both robots touch, in metres. */
const TOUCHES = 0.004;
const PUSHED_AFTER = 0.3;
/** A robot that has moved less than this while a key was down is stuck. */
const HARDLY = { metres: 0.012, turn: degrees(3), seconds: 1 } as const;

export class TroubleWatch {
  private touchedSince: number | null = null;
  /** Where it was when it last moved, and when. */
  private from: Stand | null = null;
  private since = 0;

  constructor(private readonly player: Player) {}

  /** Call once in every step with the keys that really go to the robot. */
  see({ held }: PlayerInput): void {
    const { stand, time } = this.player;
    if (gapToRival(this.player) < TOUCHES) this.touchedSince ??= time;
    else this.touchedSince = null;
    const wants = ['forward', 'back', 'left', 'right'].some((key) => held.has(key as never));
    const { from } = this;
    const moved =
      !from ||
      Math.hypot(stand.x - from.x, stand.z - from.z) > HARDLY.metres ||
      Math.abs(wrapAngle(stand.heading - from.heading)) > HARDLY.turn;
    if (wants && !moved) return;
    this.from = stand;
    this.since = time;
  }

  get isPushed(): boolean {
    return this.touchedSince !== null && this.player.time - this.touchedSince > PUSHED_AFTER;
  }

  get isStuck(): boolean {
    return this.player.time - this.since > HARDLY.seconds;
  }

  /** Forgets what was, to try something new. */
  reset(): void {
    this.from = null;
  }
}
