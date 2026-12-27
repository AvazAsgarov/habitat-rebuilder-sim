/** Where the hall's light does not reach: below robots, wheels and pieces that are close to the ground. */
import { headingOf, rotate, scale, type Transform, type Vec3 } from '../shared/math';
import { STRIDE, transformAt } from '../sim/frame';
import type { SceneFrame } from '../sim/types';
import { CONE, pieceHeight, pieceRadius, type PieceKind } from '../spec/pieces';
import type { ContactShadows, Spot } from './decals';
import type { RobotModel } from './robots/model';
import { supportHeight } from './support';

/** How strongly things darken the ground right below them. */
const CONTACT = 0.55;
/**
 * So far beside a standing piece its darkness ends, and beside the thin tip of a cone sooner. The
 * higher a piece is, the wider and paler it gets.
 */
const BLUR = 0.013;
const BLUR_PER_HEIGHT = 0.5;
/** As high as this a piece darkens nothing any more. */
const FADES_AT = 0.12;
/** The belly of a lying piece rises slowly beside the line on which it lies: so many radii count. */
const BELLY = 2;
/** Below a tipped foot it stays dark up to where the foam is lifted by this much. */
const LIFTED = 0.02;
/** The dark disc ends this far inside the edge of the foam. */
const INSET = 0.002;
const UP: Vec3 = [0, 1, 0];

export function castContacts(
  contacts: ContactShadows,
  robots: readonly RobotModel[],
  kinds: readonly PieceKind[],
  scene: SceneFrame,
): void {
  contacts.begin();
  robots.forEach((model, r) => castRobot(contacts, model, scene.robots[r]!));
  kinds.forEach((_, i) => castPiece(contacts, kinds, scene.pieces, i));
  contacts.end();
}

function castRobot(contacts: ContactShadows, model: RobotModel, values: Float32Array): void {
  const { robot } = model;
  const base = model.frameIn(values);
  const heading = headingOf(base.rotation);
  const deck = robot.parts[0]!.colliders[0];
  const size: Vec3 = deck?.shape.type === 'box' ? deck.shape.size : [0.3, 0, 0.3];
  const [x, , z] = rotate(base.rotation, deck?.at ?? [0, 0, 0]);
  const rise = Math.max(0, base.position[1]);
  contacts.add(
    below({
      x: base.position[0] + x,
      z: base.position[2] + z,
      halfLength: size[0] / 2 - 0.05,
      halfWidth: size[2] / 2 - 0.04,
      heading,
      blur: 0.15 + rise,
      strength: CONTACT * (1 - rise * 3),
    }),
  );
  robot.wheels.forEach((wheel, w) => {
    const o = (robot.parts.length + w) * STRIDE;
    const gap = values[o + 1]! - wheel.radius;
    contacts.add(
      below({
        x: values[o]!,
        z: values[o + 2]!,
        halfLength: 0.006,
        halfWidth: wheel.width / 2 - 0.002,
        heading,
        blur: 0.034,
        strength: 0.75 * (1 - gap / 0.03),
      }),
    );
  });
}

/** Something with four corners. */
interface Slab {
  /** Its middle. */
  readonly x: number;
  readonly z: number;
  readonly halfLength: number;
  readonly halfWidth: number;
  readonly heading: number;
  /** How far the darkness reaches beyond it. */
  readonly blur: number;
  readonly strength: number;
}

function below({ x, z, halfLength, halfWidth, heading, blur, strength }: Slab): Spot {
  return {
    x: x - Math.cos(heading) * halfLength,
    y: 0,
    z: z + Math.sin(heading) * halfLength,
    disc: 0,
    heading,
    length: 2 * halfLength,
    halfWidth,
    reach: [blur, blur, blur, blur],
    strength: [strength, strength],
  };
}

function castPiece(
  contacts: ContactShadows,
  kinds: readonly PieceKind[],
  pieces: Float32Array,
  i: number,
): void {
  contacts.add(
    pieceSpot(kinds[i]!, transformAt(pieces, i), (x, z, under) =>
      supportHeight(x, z, under, kinds, pieces, i),
    ),
  );
}

/**
 * What a piece darkens has the shape of what comes close to the ground: a disc below its foot, and a
 * line below its belly, from the lowest point of the lower end to the lowest point of the other one.
 * A standing piece has only the disc, a lying one only the line, and in between one becomes the other.
 */
export function pieceSpot(
  kind: PieceKind,
  { position: [x, y, z], rotation }: Transform,
  groundBelow: (x: number, z: number, under: number) => number,
): Spot {
  const half = pieceHeight(kind) / 2;
  const ends = [pieceRadius(kind), kind === 'cone' ? CONE.tipRadius : pieceRadius(kind)] as const;
  const axis = rotate(rotation, UP);
  const isHeadDown = axis[1] < 0;
  // From the lower end to the other one.
  const [toX, stands, toZ] = isHeadDown ? scale(axis, -1) : axis;
  const [low, high] = isHeadDown ? [ends[1], ends[0]] : ends;
  const lies = Math.hypot(toX, toZ);
  const [aheadX, aheadZ] = lies > 0 ? [toX / lies, toZ / lies] : [1, 0];
  const lowest = [y - half * stands - low * lies, y + half * stands - high * lies] as const;
  const disc = lies > 0 ? Math.min(low - INSET, (LIFTED * stands) / (2 * lies)) : low - INSET;
  // Both along the ground, seen from the middle of the piece. The disc ends at the lowest point of the
  // lower end, and its middle, where the line begins, lies so far behind that point.
  const from = (low - INSET) * stands - disc - half * lies;
  // The line ends at the lowest point of the other end.
  const to = (high - INSET) * stands + half * lies;
  const place = [x + aheadX * from, z + aheadZ * from] as const;
  const ground = groundBelow(...place, lowest[0]);
  const [near, far] = lowest.map((height) => Math.max(0, height - ground)) as [number, number];
  const strengthAt = (gap: number): number => CONTACT * Math.max(0, 1 - gap / FADES_AT);
  const first = Math.min(BLUR, low) + near * BLUR_PER_HEIGHT;
  // Of a standing piece the other end is high up, and says nothing about the ground.
  const last = Math.min(BLUR, high) + (near + (far - near) * lies) * BLUR_PER_HEIGHT;
  // Beside the line the foam rises as a round belly, slower the thicker it is there. Behind the disc a
  // tipped foot rises slowly as well, but the foot of a lying piece goes straight up: nothing to darken.
  const belly = BELLY * lies;
  return {
    x: place[0],
    y: ground,
    z: place[1],
    disc,
    heading: Math.atan2(-aheadZ, aheadX),
    length: Math.max(0, to - from),
    halfWidth: 0,
    reach: [first + belly * stands * low, last, first + belly * low, last + belly * high],
    strength: [strengthAt(near), strengthAt(far)],
  };
}
