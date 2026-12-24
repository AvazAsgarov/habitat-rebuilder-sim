/** The robot in the player's hand, in the menu. */
import { add, clamp, normalize, scale, sub, type Vec3 } from '../shared/math';
import { liftOver, type CameraPose, type Point } from './cameras';
import { Follow } from './follow';
import { HAND } from './free-camera';
import { DRAG, orbitOf, placeOn, STEEPEST } from './orbit';
import type { Outline } from './outline';

/** As near as the smallest screw can still be seen as one, and a little back. */
const NEAREST = 0.16;
const FARTHEST = 1.2;
/** The lowest point to look at, in metres. */
const GROUND = 0.01;

/** Until the player touches it, the picture only sways a little. */
export class MenuHand {
  private azimuth = 0;
  private elevation = 0;
  private near = 1;
  /** From the middle of the robot to the detail that the player looks at. */
  private aside: Vec3 = [0, 0, 0];
  private readonly eases = [HAND, HAND, HAND, HAND, HAND, HAND].map((time) => new Follow(time));
  /** The menu's own look at the robot, and the picture that the player sees. */
  private last: { readonly menu: CameraPose; readonly shown: CameraPose } | null = null;
  /** How near the robot lets the hand come from here, while that is less than the hand wants. */
  private held = 0;
  private robotId: string | null = null;

  /** Nobody has touched another robot yet, or the same one after a match, which is null. */
  meet(robotId: string | null): void {
    if (robotId !== this.robotId) this.letGo();
    this.robotId = robotId;
  }

  /** Shares of the height of the picture, to the right and down. */
  turn(right: number, down: number): void {
    this.azimuth -= right * DRAG;
    this.elevation += down * DRAG;
  }

  /** What is under the pointer stays there. `at` goes from -1 to 1 in both directions. */
  zoom(factor: number, at: readonly [number, number], aspect: number): void {
    // At the skin of the robot the wheel has nowhere to go, and the way back begins there at once.
    if (factor < 1 && this.held > 0) return;
    const near = clamp(Math.max(this.near, this.held) * factor, NEAREST, FARTHEST);
    if (this.last) {
      const { menu, shown } = this.last;
      const { azimuth, distance } = orbitOf(shown);
      // The picture still runs after the wheel, so the detail is where it is seen now, and it has
      // to stand at the same place of the picture when everything has come to rest.
      const rest = orbitOf(menu).distance * near;
      const half = Math.tan(shown.fov / 2) * (distance - rest);
      const right = (at[0] - shown.shift[0]) * half * aspect;
      const up = (at[1] - shown.shift[1]) * half;
      this.aside = [
        shown.target[0] - menu.target[0] + Math.cos(azimuth) * right + shown.up[0] * up,
        shown.target[1] - menu.target[1] + shown.up[1] * up,
        shown.target[2] - menu.target[2] - Math.sin(azimuth) * right + shown.up[2] * up,
      ];
    }
    this.near = near;
    // From farther away there is nothing beside the robot to look at.
    const reach = 0.5 * Math.max(0, 1 - near);
    const far = Math.hypot(...this.aside);
    if (far > reach) this.aside = this.aside.map((value) => (value * reach) / far) as Point;
  }

  letGo(): void {
    [this.azimuth, this.elevation, this.near, this.aside] = [0, 0, 1, [0, 0, 0]];
    this.held = 0;
  }

  /** True while the player looks at a detail: then the robot should hold still. */
  get isNear(): boolean {
    return this.near < 0.75;
  }

  /** The camera stays outside of the outline, on whichever side it is. */
  update(menu: CameraPose, dt: number, outline?: Outline): CameraPose {
    const base = orbitOf(menu);
    // Counted from the detail, or the hand would go on below the lowest picture.
    const below = 0.03 - Math.max(GROUND, base.target[1] + this.aside[1]);
    const lowest = Math.asin(Math.max(-1, below / (base.distance * this.near)));
    const elevation = clamp(base.elevation + this.elevation, lowest, STEEPEST);
    this.elevation = elevation - base.elevation;
    const goals = [this.azimuth, this.elevation, this.near, ...this.aside];
    const [turned, raised, near, x, y, z] = this.eases.map((ease, i) => ease.update(goals[i]!, dt));
    const aside: Point = [
      base.target[0] + x!,
      Math.max(GROUND, base.target[1] + y!),
      base.target[2] + z!,
    ];
    const target: Point = [...(outline?.within(base.target, aside) ?? aside)];
    const wanted = base.distance * near!;
    const place = (distance: number) =>
      placeOn({
        target,
        distance,
        azimuth: base.azimuth + turned!,
        elevation: base.elevation + raised!,
      });
    const way = normalize(sub(place(1).position, target));
    const least = outline?.wayOut(target, way) ?? 0;
    this.held = least > wanted ? least / base.distance : 0;
    const { position, up } = place(Math.max(wanted, least));
    const shown = { ...menu, up, position: outside(liftOver(position), way, outline), target };
    this.last = { menu, shown };
    return shown;
  }
}

/** Lifted over the mat, the camera may touch the robot again: then it goes straight back. */
function outside(position: Point, [x, , z]: Vec3, outline?: Outline): Point {
  const back = normalize([x, 0, z]);
  return [...add(position, scale(back, outline?.wayOut(position, back) ?? 0))];
}
