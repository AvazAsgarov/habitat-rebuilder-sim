/** When a team had its robot in its hands, so that the picture can show them. */
import type { WorldState } from '../sim/types';
import type { Team } from '../spec/field';

/** Seconds in which the hands reach the robot, and in which they go away again. */
export const REACH_SECONDS = 0.3;

export interface Rescue {
  /** Seconds since the team reached for its robot. */
  readonly since: number;
  /** Seconds since it let go, while its hands are still on their way. */
  readonly over?: number;
}
export type Rescues = Readonly<Partial<Record<Team, Rescue>>>;

/** The last rescue of each robot, in steps of the world. It never changes afterwards. */
export type RescueMemory = Readonly<
  Partial<Record<Team, { readonly from: number; readonly to: number | null }>>
>;

export class RescueWatch {
  private last: RescueMemory = {};

  /** `rate`: steps in a second. */
  constructor(private readonly rate: number) {}

  watch({ tick, robots }: WorldState): void {
    for (const { team, rescueIn } of robots) {
      const last = this.last[team];
      const wasHeld = last?.to === null;
      if ((rescueIn !== null) === wasHeld) continue;
      const now = wasHeld ? { ...last, to: tick } : { from: tick, to: null };
      this.last = { ...this.last, [team]: now };
    }
  }

  /** Undefined as long as no hand is near a robot. */
  at(tick: number): Rescues | undefined {
    const seconds = (steps: number): number => steps / this.rate;
    const near = Object.entries(this.last).flatMap(([team, { from, to }]) => {
      const since = seconds(tick - from);
      if (to === null) return [[team, { since }]];
      const over = seconds(tick - to);
      return over < REACH_SECONDS ? [[team, { since, over }]] : [];
    });
    return near.length > 0 ? (Object.fromEntries(near) as Rescues) : undefined;
  }

  save(): RescueMemory {
    return this.last;
  }

  restore(memory: RescueMemory): void {
    this.last = memory;
  }
}

/** The same a moment later. A replay shows more pictures than it has recorded. */
export const laterBy = (rescues: Rescues, seconds: number): Rescues =>
  Object.fromEntries(
    Object.entries(rescues).map(([team, { since, over }]) => [
      team,
      { since: since + seconds, ...(over !== undefined && { over: over + seconds }) },
    ]),
  );
