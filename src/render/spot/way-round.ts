/**
 * Leads a camera that goes round a spot past everything that stands in its way: it goes back for a
 * moment, and if something stands behind it, too, over it. It never jumps.
 */
import { clamp, type Vec3 } from '../../shared/math';
import { mix } from '../follow';
import { placeOn, STEEPEST, type Orbit } from '../orbit';
import type { Skins } from './skins';

type Place = Pick<Orbit, 'azimuth' | 'elevation' | 'distance'>;

/** How far it had to leave the way of the hand: metres farther back, and radians higher. */
interface Detour {
  readonly back: number;
  readonly up: number;
}

/** Metres between two places that are tried: no part of a robot is so small. */
const STEP = 0.02;
/** Metres a second: of the camera itself, and of a detour. */
const FASTEST = 9;
const DETOUR = 3;
/** Seconds until it dares to come back from a detour, and in which it does so. */
const CAREFUL = 0.25;
const RETURN = 0.3;

export class WayRound {
  /** Where the hand would have the camera now, without anything in the way. */
  private hand: Place | null = null;
  private detour: Detour = { back: 0, up: 0 };
  /** Seconds since something stood in the way. */
  private clear = CAREFUL;

  constructor(private readonly target: Vec3) {}

  /** The place for the next picture on the way to `goal`. */
  update(goal: Place, skins: Pick<Skins, 'isFree'>, dt: number): Vec3 {
    const isFree = (hand: Place, detour: Detour): boolean =>
      skins.isFree(this.positionOf(hand, detour));
    if (!this.hand) {
      this.hand = goal;
      this.detour = firstFree((detour) => isFree(goal, detour));
      return this.positionOf(goal, this.detour);
    }
    this.clear += dt;
    if (this.clear > CAREFUL) this.comeBack(dt, isFree);
    this.go(goal, dt, isFree);
    return this.positionOf(this.hand, this.detour);
  }

  private go(goal: Place, dt: number, isFree: (hand: Place, detour: Detour) => boolean): void {
    let hand = this.hand!;
    let { detour } = this;
    const far = distanceOf(hand, goal);
    const steps = Math.max(1, Math.ceil(far / STEP));
    const most = Math.max(1, Math.ceil((FASTEST * dt) / STEP));
    let rest = DETOUR * dt;
    for (let i = 0; i < Math.min(steps, most); i++) {
      const next = between(hand, goal, 1 / (steps - i));
      while (!isFree(next, detour) && rest > 0) {
        this.clear = 0;
        const size = Math.min(STEP / 2, rest);
        rest -= size;
        const back = { ...detour, back: detour.back + size };
        const up = { ...detour, up: detour.up + size / hand.distance };
        if (isFree(next, back)) detour = back;
        else detour = [back, up].find((other) => isFree(hand, other)) ?? detour;
      }
      if (!isFree(next, detour)) break;
      hand = next;
    }
    this.hand = hand;
    this.detour = detour;
  }

  private comeBack(dt: number, isFree: (hand: Place, detour: Detour) => boolean): void {
    const { back, up } = this.detour;
    const left = Math.exp(-dt / RETURN);
    const found = [
      { back: back * left, up: up * left },
      { back: back * left, up },
      { back, up: up * left },
    ].find((detour) => isFree(this.hand!, detour));
    if (found) this.detour = found;
  }

  private positionOf({ azimuth, elevation, distance }: Place, { back, up }: Detour): Vec3 {
    return placeOn({
      target: this.target,
      azimuth,
      elevation: Math.min(STEEPEST, elevation + up),
      distance: distance + back,
    }).position;
  }
}

/** The camera starts at its goal, or as near to it as something lets it: farther back, or higher. */
function firstFree(isFree: (detour: Detour) => boolean): Detour {
  for (let up = 0; up < STEEPEST; up += 0.1) {
    for (let back = 0; back < 1; back += STEP) {
      if (isFree({ back, up })) return { back, up };
    }
  }
  return { back: 0, up: 0 };
}

const between = (a: Place, b: Place, t: number): Place => ({
  azimuth: mix(a.azimuth, b.azimuth, t),
  elevation: mix(a.elevation, b.elevation, t),
  distance: mix(a.distance, b.distance, t),
});

/** Metres from one place to the other, along the ball. */
function distanceOf(a: Place, b: Place): number {
  const flat = Math.cos(clamp(Math.min(a.elevation, b.elevation), 0, STEEPEST));
  return Math.hypot(
    (b.azimuth - a.azimuth) * flat * a.distance,
    (b.elevation - a.elevation) * a.distance,
    b.distance - a.distance,
  );
}
