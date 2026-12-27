/** How far away the camera of a replay stands, so that a scene fills what is free of the picture. */
import { clamp, dot, sub, type Vec3 } from '../../shared/math';
import { cross } from '../../shared/transform';
import { degrees } from '../../spec/units';
import { placeOn } from '../orbit';
import type { Edges, Size } from '../types';
import type { Angle } from './angle';

export const FOV = degrees(34);
/** Metres. */
export const NEAREST = 0.22;
export const FARTHEST = 5;
/** The things keep this share of the free picture away from its edges. */
const MARGIN = 0.06;
/** In a picture with less room than this the things have to be cut off. */
const LEAST = 0.08;
/** Metres round the middle of a piece that a plate in a corner must not hide. */
const PIECE = 0.06;

interface Fit {
  readonly distance: number;
  readonly fov: number;
  /** The scene stands in the middle between them. */
  readonly edges: Edges;
}

/** What is known about the things of a scene. */
export interface Extent {
  readonly middle: Vec3;
  /** A ball round everything. */
  readonly radius: number;
  /** Places that all have to be seen, however small that makes them, and the metres round each. */
  readonly whole: readonly Vec3[];
  readonly around: number;
  /** Height of the picture as an angle, if not `FOV`. The smaller, the farther away it is taken. */
  readonly fov?: number;
}

/** A spot in the picture, from the point in its middle: to the right, up and towards the camera. */
type Place = readonly [number, number, number];

export function fitOf(extent: Extent, angle: Angle, aspect: number, edges: Edges): Fit {
  const { middle, radius, whole, around, fov = FOV } = extent;
  if (whole.length === 0) return fitBall(radius, aspect, edges);
  const { position, up } = placeOn({ target: [0, 0, 0], distance: 1, ...angle });
  const right = cross(up, position);
  const places = whole.map((point): Place => {
    const from = sub(point, middle);
    return [dot(from, right), dot(from, up), dot(from, position)];
  });
  const fit = fitAll(places, around, fov, aspect, edges, edges);
  if (!places.some((place) => isUnderCorner(place, aspect, fit))) return fit;
  return fitAll(places, around, fov, aspect, edges, withoutCorners(edges));
}

function fitBall(radius: number, aspect: number, edges: Edges): Fit {
  const { up: tall, left: wide } = roomIn(edges, edges, aspect);
  const half = Math.atan(Math.max(LEAST, Math.tan(FOV / 2) * Math.min(tall, wide)));
  return { distance: clamp(radius / Math.sin(half), NEAREST, FARTHEST), fov: FOV, edges };
}

/**
 * The camera goes back until it sees all of them, and stands so that `clear` is round its middle: no
 * plate may hide a piece there. The air round the pieces has to fit into `edges` only. At the wall of
 * the hall the camera opens its lens.
 */
function fitAll(
  places: readonly Place[],
  around: number,
  fov: number,
  aspect: number,
  edges: Edges,
  clear: Edges,
): Fit {
  const forAir = roomIn(edges, clear, aspect);
  const forPieces = roomIn(clear, clear, aspect);
  /** How wide the lens has to be for one that is a metre away. */
  const lensFor = ([x, y]: Place): number =>
    Math.max(
      ...[
        { room: forAir, wide: around } as const,
        { room: forPieces, wide: PIECE } as const,
      ].flatMap(({ room, wide }) => [
        (wide - x) / room.left,
        (wide + x) / room.right,
        (wide + y) / room.up,
        (wide - y) / room.down,
      ]),
    );
  const usual = Math.tan(fov / 2);
  const needed = Math.max(...places.map((place) => lensFor(place) / usual + place[2]));
  const distance = clamp(needed, NEAREST, FARTHEST);
  const lens = Math.max(usual, ...places.map((place) => lensFor(place) / (distance - place[2])));
  return { distance, fov: 2 * Math.atan(lens), edges: clear };
}

/** From the middle of `clear` to each of these edges, where half the height of the picture is 1. */
function roomIn(edges: Edges, clear: Edges, aspect: number) {
  const across = (1 + clear.left - clear.right) / 2;
  const down = (1 + clear.top - clear.bottom) / 2;
  const room = (share: number, unit: number): number =>
    Math.max(LEAST, unit * (2 * share - MARGIN));
  return {
    left: room(across - edges.left, aspect),
    right: room(1 - edges.right - across, aspect),
    up: room(down - edges.top, 1),
    down: room(1 - edges.bottom - down, 1),
  };
}

function isUnderCorner([x, y, z]: Place, aspect: number, { distance, fov, edges }: Fit): boolean {
  const { top, bottom, left, right, corners = {} } = edges;
  const { topLeft, bottomLeft, bottomRight } = corners;
  const high = 2 * Math.tan(fov / 2) * (distance - z);
  const middle = { across: (1 - left - right) / 2, down: (1 - top - bottom) / 2 };
  // Free shares of the picture between the thing and each edge.
  const [aside, above] = [x / high / aspect, y / high];
  const [wide, tall] = [PIECE / high / aspect, PIECE / high];
  const [toLeft, toRight] = [middle.across + aside - wide, middle.across - aside - wide];
  const [toTop, toBottom] = [middle.down - above - tall, middle.down + above - tall];
  const hides = (corner: Size | undefined, across: number, down: number): boolean =>
    corner !== undefined && across < corner.width && down < corner.height;
  return (
    hides(topLeft, toLeft, toTop) ||
    hides(bottomLeft, toLeft, toBottom) ||
    hides(bottomRight, toRight, toBottom)
  );
}

/** Only what lies between the plates in the corners, from the left to the right edge. */
function withoutCorners({ top, bottom, left, right, corners = {} }: Edges): Edges {
  const { topLeft, bottomLeft, bottomRight } = corners;
  return {
    top: top + (topLeft?.height ?? 0),
    bottom: bottom + Math.max(bottomLeft?.height ?? 0, bottomRight?.height ?? 0),
    left,
    right,
  };
}
