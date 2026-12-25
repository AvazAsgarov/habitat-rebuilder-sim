import { overlaps } from '../rules/zones';
import { headingOf, tiltAngle, wrapAngle } from '../shared/math';
import type { BodyRef, PieceState, RobotState, WorldState } from '../sim/types';
import { CONE } from '../spec/pieces';
import { degrees } from '../spec/units';

/** The way that a robot has to drive to get off a cone. */
export type WayOff = 'back' | 'forward';

/** Seconds with a key held in which the robot hardly moves. */
const PATIENCE = 2;
/** A robot that has moved or turned more than this is not stuck. The wheels slip, so it does wobble. */
const HARDLY = { metres: 0.05, turn: degrees(12) } as const;
/** This far away the cone may come along, but it no longer stops the robot. */
const FREE = 0.15;

/** Notices a robot that hangs on a fallen cone, with its frame on the foam and its wheels in the air. */
export class ConeWatch {
  /** Where the robot last moved, or where it got stuck. */
  private from: { x: number; z: number; heading: number } | null = null;
  private seconds = 0;
  private way: WayOff | null = null;

  /** The way off from the moment the hint should appear until the robot is free, otherwise null. */
  update(state: WorldState, robot: RobotState, dt: number): WayOff | null {
    const [x, , z] = robot.position;
    const heading = headingOf(robot.rotation);
    const { from } = this;
    const moved = from ? Math.hypot(x - from.x, z - from.z) : Infinity;
    if (this.way) {
      if (moved < FREE && liesOnCone(state, robot)) return this.way;
      this.way = null;
    }
    const turned = from ? Math.abs(wrapAngle(heading - from.heading)) : 0;
    // Whoever pushes at a wall, at the bumper or at the other robot stands still for another reason.
    if (moved > HARDLY.metres || turned > HARDLY.turn || leansOnSomething(state, robot)) {
      this.from = { x, z, heading };
      this.seconds = 0;
    }
    const { forward, turn } = robot.drive;
    if (forward !== 0 || turn !== 0) this.seconds += dt;
    if (this.seconds >= PATIENCE && liesOnCone(state, robot)) {
      this.way = forward < 0 ? 'forward' : 'back';
    }
    return this.way;
  }
}

const isPart = (ref: BodyRef, { team }: RobotState): boolean => ref.startsWith(`robot:${team}:`);

/** Everything that touches the robot, except the mat. */
export const touching = ({ contacts }: WorldState, robot: RobotState): BodyRef[] =>
  contacts
    .filter(({ a, b }) => isPart(a, robot) !== isPart(b, robot))
    .map(({ a, b }) => (isPart(a, robot) ? b : a))
    .filter((ref) => ref !== 'mat');

const leansOnSomething = (state: WorldState, robot: RobotState): boolean =>
  touching(state, robot).some((ref) => !ref.startsWith('piece:'));

function liesOnCone(state: WorldState, robot: RobotState): boolean {
  const touched = touching(state, robot);
  return state.pieces.some(
    (piece) =>
      touched.includes(`piece:${piece.id}`) && isFallenCone(piece) && isUnder(piece, robot),
  );
}

const isFallenCone = ({ kind, rotation }: PieceState): boolean =>
  kind === 'cone' && tiltAngle(rotation) > degrees(45);

const isUnder = ({ position: [x, y, z] }: PieceState, { footprint }: RobotState): boolean =>
  y < CONE.height / 2 &&
  overlaps(footprint, {
    minX: x - CONE.radius,
    maxX: x + CONE.radius,
    minZ: z - CONE.radius,
    maxZ: z + CONE.radius,
  });
