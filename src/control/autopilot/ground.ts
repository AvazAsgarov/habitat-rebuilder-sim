/** What it costs to move the robot over the floor: time, pushed pieces, and forbidden places. */
import { grow, overlaps } from '../../rules/zones';
import { wrapAngle, type Vec2 } from '../../shared/math';
import type { PieceState } from '../../sim/types';
import {
  BUMPER,
  CONTAINER,
  CONTAINER_SPOTS,
  FIELD_SIZE,
  otherTeam,
  sideOf,
  type FloorRect,
} from '../../spec/field';
import { pieceRadius } from '../../spec/pieces';
import { degrees } from '../../spec/units';
import { BEND, headingOn, type Leg } from './driving';
import type { Care } from './options';
import type { Player, Stand } from './player';
import type { Box, Hand, Shape } from './shape';
import { lyingAround } from './sight';

/** Seconds that a pushed piece costs. A cone falls over, and nobody can pick it up any more. */
const PUSHED = { block: 5, cone: 9 } as const;
/**
 * Seconds that a way through a forbidden place costs. It is not infinite: a robot that has got into
 * such a place still has to find the best way out.
 */
const FORBIDDEN = 40;
/**
 * Seconds for each metre that a hand on its way down reaches into a wall. The wall pushes the robot
 * back: after one or two centimetres the hand often still gets its piece, after more it hangs there.
 */
const LEANS = 400;

/** Seconds for getting to speed and stopping again, and the speeds in between, all measured. */
const START_AND_STOP = 0.5;
export const SPEED = 1.43;
const START_AND_STOP_TURN = 0.35;
const TURN_SPEED = degrees(195);
const NO_TURN = degrees(1.5);

export const turnSeconds = (angle: number): number =>
  Math.abs(angle) < NO_TURN ? 0 : START_AND_STOP_TURN + Math.abs(angle) / TURN_SPEED;
export const driveSeconds = (distance: number): number => START_AND_STOP + distance / SPEED;

/** A robot never drives exactly where it wants. */
const FROM_BORDER = 0.06;
const FROM_BUMPER = 0.02;
const FROM_WALL = 0.005;
const SLIDES = 0.005;

const WALL = FIELD_SIZE / 2 - FROM_WALL;
/** The front edge of the containers at the height of a robot's frame. */
const CONTAINERS_Z = CONTAINER_SPOTS[0]!.position[2] + CONTAINER.topWidth / 2 - 0.01;
const BUMPER_FROM = BUMPER.centerZ - BUMPER.width / 2 - FROM_BUMPER;
const BUMPER_TO = BUMPER.centerZ + BUMPER.width / 2 + FROM_BUMPER;

/** A turn is looked at every so many radians. */
const SWING = degrees(8);

/** The corners of a box around a robot that stands here. */
function cornersOf({ front, back, side }: Box, { x, z, heading }: Stand): Vec2[] {
  const [fx, fz] = [Math.cos(heading), -Math.sin(heading)];
  const corner = (ahead: number, right: number): Vec2 => [
    x + ahead * fx - right * fz,
    z + ahead * fz + right * fx,
  ];
  return [corner(front, side), corner(front, -side), corner(back, -side), corner(back, side)];
}

export interface LegCost {
  readonly cost: number;
  /** The part of it for pushed pieces. */
  readonly damage: number;
  readonly pushed: ReadonlySet<PieceState>;
  readonly end: Stand;
}

export class Ground {
  private readonly shape: Shape;
  private readonly care: Care;
  private readonly pieces: readonly PieceState[];
  private readonly forbidden: readonly FloorRect[];
  /** Farther from the axle than this, a turning robot touches nothing. */
  private readonly radius: number;
  /** A robot that already stands close to a wall or a container may leave along it. */
  private readonly wall: number;
  private readonly containers: number;

  constructor({ state, team, shape, stand, options }: Player) {
    this.shape = shape;
    this.care = options.care;
    const now = cornersOf(shape.body, stand);
    this.wall = Math.max(WALL, ...now.map(([x]) => Math.abs(x) + SLIDES));
    this.containers = Math.min(CONTAINERS_Z, ...now.map(([, z]) => z - SLIDES));
    this.pieces = lyingAround(state);
    this.forbidden = Object.values(sideOf(otherTeam(team))).map((zone) => grow(zone, FROM_BORDER));
    const { front, back, side } = shape.body;
    this.radius = Math.hypot(Math.max(front, -back), side);
  }

  /** Seconds for one leg after another one, turning included, with a surcharge for all damage. */
  costOf(from: Stand, leg: Leg, before?: Leg): LegCost {
    const heading = headingOn(from, leg);
    const end = { x: leg.to[0], z: leg.to[1], heading };
    const angle = wrapAngle(heading - from.heading);
    const way = Math.hypot(end.x - from.x, end.z - from.z);
    const flows = before?.backwards === leg.backwards && Math.abs(angle) < BEND;
    const pushed = new Set<PieceState>();
    let cost = flows ? way / SPEED : turnSeconds(angle) + driveSeconds(way);
    if (!flows && !this.turns(from, angle, pushed)) cost += FORBIDDEN;
    if (!this.drives({ ...from, heading }, leg.backwards ? -way : way, pushed)) cost += FORBIDDEN;
    let damage = 0;
    for (const { kind } of pushed) damage += PUSHED[kind];
    return { cost: cost + damage, damage, pushed, end };
  }

  /** Seconds for the pieces that a lowered hand would hit next to the one it wants. */
  crowded(stand: Stand, hand: Box, wanted: PieceState): number {
    const hit = new Set<PieceState>();
    this.touch(hand, stand, 0, hit);
    hit.delete(wanted);
    let cost = 0;
    for (const { kind } of hit) cost += PUSHED[kind];
    return cost;
  }

  /** Seconds for a hand that comes down too close to a wall. */
  leaning(stand: Stand, { way }: Hand): number {
    const outmost = cornersOf(way, stand).map(([x, z]) => Math.max(Math.abs(x), z));
    return LEANS * Math.max(0, Math.max(...outmost) - WALL);
  }

  /** Notes the pieces that a turn on the spot pushes. False when the turn is forbidden. */
  private turns(from: Stand, angle: number, pushed: Set<PieceState>): boolean {
    if (Math.abs(angle) < NO_TURN) return true;
    const near = this.pieces.filter(
      ({ position: [x, , z] }) => Math.hypot(x - from.x, z - from.z) < this.radius + 0.06,
    );
    const samples = Math.ceil(Math.abs(angle) / SWING);
    let allowed = true;
    for (let i = 1; i <= samples; i++) {
      const stand = { ...from, heading: from.heading + (i / samples) * angle };
      this.touch(this.shape.body, stand, this.care.clearance, pushed, near);
      const outline = cornersOf(this.shape.body, stand);
      allowed &&= this.isFree(outline) && !isOnBumper(outline);
    }
    return allowed;
  }

  /** The same for a straight way; a negative one goes backwards. */
  private drives(from: Stand, way: number, pushed: Set<PieceState>): boolean {
    const { front, back, side } = this.shape.body;
    const swept = { front: front + Math.max(0, way), back: back + Math.min(0, way), side };
    this.touch(swept, from, this.care.clearance, pushed);
    const outline = cornersOf(swept, from);
    if (!this.isFree(outline)) return false;
    if (!isOnBumper(outline)) return true;
    // Over the bumper it goes straight and without stopping.
    const end = {
      x: from.x + way * Math.cos(from.heading),
      z: from.z - way * Math.sin(from.heading),
      heading: from.heading,
    };
    const slant = Math.abs(Math.cos(from.heading));
    return slant < Math.sin(this.care.slant) && !isOnBumper(cornersOf(this.shape.body, end));
  }

  /** Adds the pieces that come closer to a box around a robot than `room`. */
  private touch(
    { front, back, side }: Box,
    { x, z, heading }: Stand,
    room: number,
    hit: Set<PieceState>,
    pieces = this.pieces,
  ): void {
    const [fx, fz] = [Math.cos(heading), -Math.sin(heading)];
    for (const piece of pieces) {
      const [px, pz] = [piece.position[0] - x, piece.position[2] - z];
      const ahead = px * fx + pz * fz;
      const right = Math.abs(pz * fx - px * fz);
      const [dx, dz] = [Math.max(back - ahead, ahead - front, 0), Math.max(right - side, 0)];
      if (Math.hypot(dx, dz) < pieceRadius(piece.kind) + room) hit.add(piece);
    }
  }

  private isFree(outline: readonly Vec2[]): boolean {
    return (
      outline.every(([x, z]) => Math.abs(x) < this.wall && z < WALL && z > this.containers) &&
      !this.forbidden.some((zone) => overlaps(outline, zone))
    );
  }
}

const isOnBumper = (outline: readonly Vec2[]): boolean =>
  outline.some(([, z]) => z > BUMPER_FROM) && outline.some(([, z]) => z < BUMPER_TO);
