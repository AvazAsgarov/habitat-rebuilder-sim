/** The camera of a replay that stays at the spot where the referee decided. The player turns it. */
import { clamp, wrapAngle, type Vec3 } from '../../shared/math';
import { degrees } from '../../spec/units';
import type { CameraPose, Rig, Subject } from '../cameras';
import { Follow } from '../follow';
import { HAND } from '../free-camera';
import { DRAG, LOWEST, STEEPEST } from '../orbit';
import type { Edges, SpotWalk } from '../types';
import type { Angle } from './angle';
import type { Skins } from './skins';
import { WayRound } from './way-round';

export const FOV = degrees(34);
/** Metres. */
const NEAREST = 0.22;
const FARTHEST = 5;
/** What a held key does in a second: radians, and the power by which the distance changes. */
const PACE = { round: 1.5, up: 0.9, nearer: 0.9 } as const;
const STANDS: SpotWalk = { right: 0, up: 0, nearer: 0 };
/** The things keep this share of the free picture away from its edges. */
const MARGIN = 0.06;

/** A card that hides more than this share of the free width has the pieces above it, not beside it. */
const WIDE_CARD = 0.4;

/** What a scene has to keep clear of. `isWhole`: every piece of it must be seen. */
export function roomFor(covered: Edges, isWhole: boolean): Edges {
  const { card, ...plates } = covered;
  if (!isWhole || !card) return covered;
  if (card.width < WIDE_CARD * (1 - plates.left - plates.right)) return covered;
  return { ...plates, bottom: plates.bottom + card.height };
}

/** From how far away a ball fills what the replay leaves free of the picture. */
export function distanceFor(
  radius: number,
  aspect: number,
  { top, bottom, left, right }: Edges,
): number {
  const tall = Math.tan(FOV / 2) * (1 - top - bottom - MARGIN);
  const wide = Math.tan(FOV / 2) * aspect * (1 - left - right - MARGIN);
  const half = Math.atan(Math.max(0.08, Math.min(tall, wide)));
  return clamp(radius / Math.sin(half), NEAREST, FARTHEST);
}

export class LookRig implements Rig {
  private azimuth: number;
  private elevation: number;
  private near = 1;
  private walking = STANDS;
  private readonly eases = [new Follow(HAND), new Follow(HAND), new Follow(HAND)] as const;
  private readonly distance = new Follow(0.25);
  private readonly shift = [new Follow(0.25), new Follow(0.25)] as const;
  private readonly way: WayRound;

  constructor(
    private readonly middle: Vec3,
    private readonly radius: number,
    private readonly angle: Angle,
    /** Everything the camera must not go into, as it is in the picture now. */
    private readonly skins: () => Skins,
    private readonly isWhole = false,
  ) {
    ({ azimuth: this.azimuth, elevation: this.elevation } = angle);
    this.way = new WayRound(middle);
  }

  /** Shares of the height of the picture, to the right and down. */
  turn(right: number, down: number): void {
    this.azimuth -= right * DRAG;
    this.elevation += down * DRAG;
  }

  /** Below 1 comes nearer. */
  zoom(factor: number): void {
    this.near *= factor;
  }

  walk(walk: SpotWalk): void {
    this.walking = walk;
  }

  /** Back to the angle that was chosen for this scene. */
  letGo(): void {
    this.azimuth += wrapAngle(this.angle.azimuth - this.azimuth);
    this.elevation = this.angle.elevation;
    this.near = 1;
  }

  update({ aspect, covered: edges }: Subject, dt: number): CameraPose {
    const covered = roomFor(edges, this.isWhole);
    const { right, up: higher, nearer } = this.walking;
    this.azimuth += right * PACE.round * dt;
    this.elevation = clamp(this.elevation + higher * PACE.up * dt, LOWEST, STEEPEST);
    const base = this.distance.update(distanceFor(this.radius, aspect, covered), dt);
    this.near = clamp(
      this.near * Math.exp(-nearer * PACE.nearer * dt),
      Math.min(1, NEAREST / base),
      Math.max(1, FARTHEST / base),
    );
    const [turned, raised, near] = this.eases;
    const [aside, above] = this.shift;
    const goal = {
      distance: base * near.update(this.near, dt),
      azimuth: turned.update(this.azimuth, dt),
      elevation: raised.update(this.elevation, dt),
    };
    return {
      position: [...this.way.update(goal, this.skins(), dt)],
      target: [...this.middle],
      fov: FOV,
      up: [0, 1, 0],
      shift: [
        aside.update(covered.left - covered.right, dt),
        above.update(covered.bottom - covered.top, dt),
      ],
    };
  }
}
