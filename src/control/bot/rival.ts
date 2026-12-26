/** The other robot on the field: where it is, where it will be in a moment, and how close. */
import type { Vec2 } from '../../shared/math';
import type { RobotState } from '../../sim/types';
import { convexHull } from '../../sim/geometry';
import type { Player } from '../autopilot/player';
import { gapBetween, moved, outlineOf, type Outline } from './outline';

/** Seconds that a driver looks ahead when another robot moves. */
const LOOK_AHEAD = 0.35;
/** With the middles of both robots farther apart than this, in metres, nothing can happen soon. */
const FAR = 1.7;

export interface Rival {
  readonly robot: RobotState;
  readonly outline: Outline;
  /** Everything it can touch within the next moment. */
  readonly soon: Outline;
}

export const rivalOf = ({ state, team }: Player): RobotState | undefined =>
  state.robots.find((robot) => robot.team !== team);

/** The other robot, or null when there is none or when it is far away. */
export function rivalNear(player: Player, far = FAR): Rival | null {
  const robot = rivalOf(player);
  if (!robot) return null;
  const [dx, dz] = [
    robot.position[0] - player.own.position[0],
    robot.position[2] - player.own.position[2],
  ];
  if (Math.hypot(dx, dz) > far) return null;
  const outline = outlineOf(robot);
  const way: Vec2 = [robot.velocity[0] * LOOK_AHEAD, robot.velocity[2] * LOOK_AHEAD];
  const soon =
    Math.hypot(...way) < 0.01 ? outline : convexHull([...outline, ...moved(outline, way)]);
  return { robot, outline, soon };
}

/** Metres of air between both robots, infinite when they are far apart. */
export function gapToRival(player: Player): number {
  const rival = rivalNear(player);
  return rival ? gapBetween(outlineOf(player.own), rival.outline) : Infinity;
}
