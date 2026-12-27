/** The camera of a replay that stays at the spot where the referee decided. The player turns it. */
import { add, clamp, wrapAngle, type Vec2, type Vec3 } from '../../shared/math';
import type { CameraPose, Rig, Subject } from '../cameras';
import { Follow } from '../follow';
import { HAND } from '../free-camera';
import { DRAG, LOWEST, STEEPEST } from '../orbit';
import type { SpotWalk } from '../types';
import type { Angle } from './angle';
import { FARTHEST, fitOf, NEAREST, type Extent } from './fit';
import type { Skins } from './skins';
import { WayRound } from './way-round';

/** What a held key does in a second: radians, and the power by which the distance changes. */
const PACE = { round: 1.5, up: 0.9, nearer: 0.9 } as const;
const STANDS: SpotWalk = { right: 0, up: 0, nearer: 0 };
/** Seconds in which the picture catches up with a robot. */
const CALM = 0.6;
/** So far the picture may stay behind a robot, in metres, also when time runs faster. */
const ROOM = 0.2;
const STAYS: Vec3 = [0, 0, 0];

export class LookRig implements Rig {
  private azimuth: number;
  private elevation: number;
  private near = 1;
  private walking = STANDS;
  private readonly eases = [new Follow(HAND), new Follow(HAND), new Follow(HAND)] as const;
  private readonly distance = new Follow(0.25);
  private readonly fov = new Follow(0.25);
  private readonly shift = [new Follow(0.25), new Follow(0.25)] as const;
  private readonly withRobot = [new Follow(CALM), new Follow(CALM)] as const;
  private readonly way: WayRound;

  constructor(
    private readonly extent: Extent,
    private readonly angle: Angle,
    /** Everything the camera must not go into, as it is in the picture now. */
    private readonly skins: () => Skins,
    /** The spot is a robot, `extent` tells what is round it, and so far the picture may go with it. */
    private readonly reach: Vec2 | null = null,
  ) {
    ({ azimuth: this.azimuth, elevation: this.elevation } = angle);
    this.way = new WayRound(extent.middle);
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

  update({ aspect, covered, robot }: Subject, dt: number): CameraPose {
    // Always for the chosen side: when the player walks round the spot, the distance is theirs.
    const { distance, fov, edges } = fitOf(this.extent, this.angle, aspect, covered);
    const { right, up: higher, nearer } = this.walking;
    this.azimuth += right * PACE.round * dt;
    this.elevation = clamp(this.elevation + higher * PACE.up * dt, LOWEST, STEEPEST);
    const base = this.distance.update(distance, dt);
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
    const gone = this.reach ? this.goWith(robot, this.reach, dt) : STAYS;
    const isFree = (point: Vec3): boolean => this.skins().isFree(add(point, gone));
    return {
      position: [...add(this.way.update(goal, { isFree }, dt), gone)],
      target: [...add(this.extent.middle, gone)],
      fov: this.fov.update(fov, dt),
      up: [0, 1, 0],
      shift: [
        aside.update(edges.left - edges.right, dt),
        above.update(edges.bottom - edges.top, dt),
      ],
    };
  }

  /** How far the picture has gone with the robot from where `extent` lies. */
  private goWith([robotX, , robotZ]: Vec3, [mostX, mostZ]: Vec2, dt: number): Vec3 {
    const [across, along] = this.withRobot;
    const [x, z] = [clamp(robotX, -mostX, mostX), clamp(robotZ, -mostZ, mostZ)];
    const [behindX, behindZ] = [x - across.update(x, dt), z - along.update(z, dt)];
    const share = Math.min(1, ROOM / Math.hypot(behindX, behindZ));
    return [x - share * behindX, 0, z - share * behindZ];
  }
}
