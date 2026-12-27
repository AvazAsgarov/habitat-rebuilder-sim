/** How a robot worked in a match: it explains why one built more trees than the other. */
import type { RobotState } from '../sim/types';
import { BUMPER, isBeyondBumper } from '../spec/field';
import { isStanding } from './standing';

export interface Work {
  /** How often it came over the bumper with a load. */
  readonly trips: number;
  /** All pieces that it brought like that. */
  readonly pieces: number;
  /** Match time in seconds when the last trip came over the bumper. */
  readonly lastTripAt: number;
  /** Seconds in which it stood still. */
  readonly stood: number;
}

/** Counts the loads that were in the hand on both sides of the bumper. */
export class Crossings {
  trips = 0;
  pieces = 0;
  private isFromNursery = false;
  /** The last load that came across, and how much of it is still in the hand. */
  private last = { load: 0, held: 0 };

  /** True when a load has just come across. `z` is where the hand is. */
  see(carrying: number, z: number): boolean {
    this.last.held = Math.min(this.last.held, carrying);
    if (this.last.held > 0 && z > BUMPER.centerZ) this.takeBack();
    const isAcross = this.isFromNursery && carrying > 0 && isBeyondBumper(z);
    if (isAcross) {
      this.trips += 1;
      this.pieces += carrying;
      this.last = { load: carrying, held: carrying };
    }
    this.isFromNursery = !isAcross && carrying > 0 && (this.isFromNursery || z > BUMPER.centerZ);
    return isAcross;
  }

  /** What goes home again was not brought. Otherwise the same load would count twice. */
  private takeBack(): void {
    const { load, held } = this.last;
    if (held === load) this.trips -= 1;
    this.pieces -= held;
    this.last = { load: 0, held: 0 };
  }
}

/** Watches one robot. Call `see` after equal parts of a second. */
export class WorkWatch {
  private readonly crossings = new Crossings();
  private lastTripAt = 0;
  private stood = 0;

  constructor(private readonly secondsBetween: number) {}

  see(robot: RobotState, carrying: number, time: number): void {
    if (this.crossings.see(carrying, robot.toolPoint[2])) this.lastTripAt = time;
    if (isStanding(robot)) this.stood += this.secondsBetween;
  }

  get work(): Work {
    const { trips, pieces } = this.crossings;
    return { trips, pieces, lastTripAt: this.lastTripAt, stood: this.stood };
  }
}
