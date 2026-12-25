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

export interface Fit {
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
}

/** A spot in the picture, from the point in its middle: to the right, up and towards the camera. */
type Place = readonly [number, number, number];

export function fitOf(extent: Extent, angle: Angle, aspect: number, edges: Edges): Fit {
  const { middle, radius, whole, around } = extent;
  if (whole.length === 0) return fitBall(radius, aspect, edges);
  const { position, up } = placeOn({ target: [0, 0, 0], distance: 1, ...angle });
  const right = cross(up, position);
  const places = whole.map((point): Place => {
    const from = sub(point, middle);
    return [dot(from, right), dot(from, up), dot(from, position)];
  });
  const fit = fitAll(places, around, aspect, edges);
  if (!places.some((place) => isUnderCorner(place, aspect, fit))) return fit;
  return fitAll(places, around, aspect, withoutCorners(edges));
}

function fitBall(radius: number, aspect: number, edges: Edges): Fit {
  const { tall, wide } = freeOf(aspect, edges);
  const half = Math.atan(Math.max(LEAST, Math.tan(FOV / 2) * Math.min(tall, wide)));
  return { distance: clamp(radius / Math.sin(half), NEAREST, FARTHEST), fov: FOV, edges };
}

/** The camera goes back until it sees all of them. At the wall of the hall it opens its lens. */
function fitAll(places: readonly Place[], around: number, aspect: number, edges: Edges): Fit {
  const { tall, wide } = freeOf(aspect, edges);
  /** How wide the lens has to be for one that is a metre away. */
  const lensFor = ([x, y]: Place): number =>
    Math.max((Math.abs(x) + around) / wide, (Math.abs(y) + around) / tall);
  const usual = Math.tan(FOV / 2);
  const needed = Math.max(...places.map((place) => lensFor(place) / usual + place[2]));
  const distance = clamp(needed, NEAREST, FARTHEST);
  const lens = Math.max(usual, ...places.map((place) => lensFor(place) / (distance - place[2])));
  return { distance, fov: 2 * Math.atan(lens), edges };
}

/** Heights and widths of the free part, where the height of the picture is 1. */
const freeOf = (aspect: number, { top, bottom, left, right }: Edges) => ({
  tall: Math.max(LEAST, 1 - top - bottom - MARGIN),
  wide: Math.max(LEAST, aspect * (1 - left - right - MARGIN)),
});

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
