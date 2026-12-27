/** What a driver who knows the rules sees when two robots touch: who started it, and who may push. */
import { follow, noEncounter } from '../../rules/play/encounter';
import { StateView } from '../../rules/state-view';
import type { Player } from '../autopilot/player';

/** A touch that lasts so many seconds is more than a bump: the other robot leans on this one. */
const LEANS = 0.3;
/** Robots that push each other jump a little. Gaps shorter than this, in seconds, do not count. */
const GAP = 0.1;
/** For so many seconds after a touch it goes on pushing itself free. The rules allow a little more. */
const STILL_HELD = 0.3;

export class Contact {
  private readonly encounter = noEncounter();
  /** Match time since which the two touch, or null. */
  private since: number | null = null;

  constructor(private readonly player: Player) {}

  /** Call once in every step, before the keys are chosen. */
  see(): void {
    const { state, time } = this.player;
    follow(this.encounter, new StateView(state));
    if (this.apart > GAP) this.since = null;
    else this.since ??= time;
  }

  /** The other robot leans on this one, and this one must not push back. */
  get isPushed(): boolean {
    return !this.mayPush && this.since !== null && this.player.time - this.since > LEANS;
  }

  /** The other robot started it and is still there. Then this one may go on and push itself free. */
  get mayPush(): boolean {
    const { starters } = this.encounter;
    const isInnocent = starters.length > 0 && !starters.includes(this.player.team);
    return isInnocent && this.apart < STILL_HELD;
  }

  /** The other robot leans on this one, whoever started it. */
  get isTouched(): boolean {
    return this.apart < GAP;
  }

  /** Seconds since the last touch. */
  private get apart(): number {
    return this.player.time - (this.encounter.touchedAt ?? -Infinity);
  }
}
