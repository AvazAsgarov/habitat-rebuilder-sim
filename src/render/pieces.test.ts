import { Matrix4, Texture, Vector3, type InstancedMesh } from 'three';
import { expect, test } from 'vitest';
import { fromAxisAngle, rotate, type Quat, type Vec3 } from '../shared/math';
import { DENT_STRIDE } from '../sim/frame';
import type { PieceKind } from '../spec/pieces';
import { Pieces } from './pieces';

const KINDS: readonly PieceKind[] = ['block', 'cone', 'block'];
const LYING: Quat = fromAxisAngle([0, 0, 1], 1.3);
const POSES = new Float32Array(
  [
    [-0.4, 0.0127, 0.8],
    [0, 0.03, 0.9],
    [0.5, 0.0127, 1],
  ].flatMap((at) => [...at, ...LYING]),
);
const PLACE: Vec3 = [0.031, 0.01, 0.022];
const PUSH: Vec3 = [-0.003, -0.001, 0];

/** The dent of a piece as it is drawn, in the world. */
function drawn(pieces: Pieces, piece: number): { place: Vector3; push: Vector3 } {
  const { mesh, index } = pieces.slotOf(piece);
  const matrix = new Matrix4();
  (mesh as InstancedMesh).getMatrixAt(index, matrix);
  const read = (name: string): Vector3 =>
    new Vector3().fromBufferAttribute(mesh.geometry.getAttribute(name), index);
  return {
    place: read('dentPlace').applyMatrix4(matrix),
    push: read('dentPush').transformDirection(matrix).multiplyScalar(read('dentPush').length()),
  };
}

test('the foam is drawn pressed in where the physics says, and nowhere else', () => {
  const pieces = new Pieces(KINDS, new Texture(), 'white');
  const dents = new Float32Array(KINDS.length * DENT_STRIDE);
  dents.set([...PLACE, ...PUSH], 6);
  pieces.place(POSES, dents);
  const { place, push } = drawn(pieces, 1);
  const wanted = rotate(LYING, PLACE).map((v, i) => v + POSES[7 + i]!);
  expect(place.distanceTo(new Vector3(...wanted))).toBeLessThan(1e-6);
  expect(push.distanceTo(new Vector3(...rotate(LYING, PUSH)))).toBeLessThan(1e-6);
  for (const other of [0, 2]) expect(drawn(pieces, other).push.length()).toBe(0);
  // The dent is gone, for example because the match went back in time.
  pieces.place(POSES, undefined);
  expect(drawn(pieces, 1).push.length()).toBe(0);
  pieces.dispose();
});
