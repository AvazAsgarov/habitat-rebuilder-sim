/** Notices when a movement does not work: something is in the way, or the robot is pushed. */
import { wrapAngle } from '../../shared/math';
import { degrees } from '../../spec/units';
import type { Player, Stand } from '../autopilot/player';
import type { PlayerInput } from '../types';
import type { Contact } from './contact';

/**
 * Blocked: the other robot is in the way. Pushed: it leans on this one. Stuck: the motors run, but
 * the robot does not move. Broken: a chain is off, or the hand holds nothing any more. Across: the
 * robot is over the line to the other side.
 */
export type Trouble = 'blocked' | 'pushed' | 'stuck' | 'broken' | 'across';

/** A robot that has moved less than this while a key was down is stuck. */
const HARDLY = { metres: 0.012, turn: degrees(3), seconds: 1 } as const;

export class TroubleWatch {
  /** Where it was when it last moved, and when. */
  private from: Stand | null = null;
  private since = 0;

  constructor(
    private readonly player: Player,
    private readonly contact: Contact,
  ) {}

  /** Call once in every step with the keys that really go to the robot. */
  see({ held }: PlayerInput): void {
    const { stand, time } = this.player;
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
    return this.contact.isPushed;
  }

  get isStuck(): boolean {
    return this.player.time - this.since > HARDLY.seconds;
  }

  /** Forgets what was, to try something new. */
  reset(): void {
    this.from = null;
  }
}
