/** The other robot on the field: where it is, where it will be in a moment, and how close. */
import type { RobotState } from '../../sim/types';
import { convexHull } from '../../sim/geometry';
import type { Player } from '../autopilot/player';
import { gapBetween, moved, outlineOf, turned, type Outline } from './outline';

/** Seconds that a driver looks ahead when another robot moves. */
const LOOK_AHEAD = 0.35;
/** With less than this in that time it stands still, in metres and radians. */
const DRIVES = 0.01;
const TURNS = 0.1;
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
  return { robot, outline, soon: soonOf(robot, outline) };
}

/** Where it drives, and where its arm swings to when it turns. */
function soonOf({ position, velocity, yawRate }: RobotState, outline: Outline): Outline {
  const [dx, dz, angle] = [velocity[0], velocity[2], yawRate].map((rate) => rate * LOOK_AHEAD);
  if (Math.hypot(dx!, dz!) < DRIVES && Math.abs(angle!) < TURNS) return outline;
  const after = (share: number): Outline =>
    moved(turned(outline, [position[0], position[2]], share * angle!), [share * dx!, share * dz!]);
  return convexHull([...outline, ...after(0.5), ...after(1)]);
}

/** Metres of air between both robots, infinite when they are far apart. */
export function gapToRival(player: Player): number {
  const rival = rivalNear(player);
  return rival ? gapBetween(outlineOf(player.own), rival.outline) : Infinity;
}
