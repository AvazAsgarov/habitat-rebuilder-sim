/** Where the hall's light does not reach: below robots, wheels and pieces that are close to the ground. */
import { headingOf, rotate, type Quat, type Vec3 } from '../shared/math';
import { STRIDE, transformAt } from '../sim/frame';
import type { SceneFrame } from '../sim/types';
import { pieceHeight, pieceRadius, type PieceKind } from '../spec/pieces';
import type { ContactShadows } from './decals';
import type { RobotModel } from './robots/model';
import { supportHeight } from './support';

/** How strongly things darken the ground right below them. */
const CONTACT = 0.55;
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
  contacts.add({
    x: base.position[0] + x,
    y: 0,
    z: base.position[2] + z,
    halfX: size[0] / 2 - 0.05,
    halfZ: size[2] / 2 - 0.04,
    heading,
    blur: 0.15 + rise,
    strength: CONTACT * (1 - rise * 3),
    round: false,
  });
  robot.wheels.forEach((wheel, w) => {
    const o = (robot.parts.length + w) * STRIDE;
    const gap = values[o + 1]! - wheel.radius;
    contacts.add({
      x: values[o]!,
      y: 0,
      z: values[o + 2]!,
      halfX: 0.006,
      halfZ: wheel.width / 2 - 0.002,
      heading,
      blur: 0.034,
      strength: 0.75 * (1 - gap / 0.03),
      round: false,
    });
  });
}

function castPiece(
  contacts: ContactShadows,
  kinds: readonly PieceKind[],
  pieces: Float32Array,
  i: number,
): void {
  const kind = kinds[i]!;
  const half = pieceHeight(kind) / 2;
  const { position, rotation } = transformAt(pieces, i);
  const [x, y, z] = position;
  // A piece on its side touches along a line; its lowest point is one radius below its middle.
  const reach = isUpright(rotation) ? half : pieceRadius(kind) * 0.8;
  const ground = supportHeight(x, z, y - reach, kinds, pieces, i);
  const gap = Math.max(0, y - reach - ground);
  contacts.add({
    x,
    y: ground,
    z,
    halfX: pieceRadius(kind) - 0.002,
    halfZ: pieceRadius(kind) - 0.002,
    heading: 0,
    blur: 0.013 + gap * 0.5,
    strength: CONTACT * Math.max(0, 1 - gap / 0.12),
    round: true,
  });
}

const isUpright = (rotation: Quat): boolean => Math.abs(rotate(rotation, UP)[1]) > 0.7;
