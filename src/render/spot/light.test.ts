import { Texture } from 'three';
import { expect, test } from 'vitest';
import { DENT_STRIDE } from '../../sim/frame';
import { Pieces } from '../pieces';
import { LitCopies } from './light';

test('a piece in the light has the dents of its original, or the dark one shows through it', () => {
  const kinds = ['cone', 'cone', 'cone'] as const;
  const pieces = new Pieces(kinds, new Texture(), 'white');
  const dents = new Float32Array(kinds.length * DENT_STRIDE);
  dents.fill(0.002, 0, DENT_STRIDE);
  dents.fill(0.004, 2 * DENT_STRIDE);
  pieces.place(new Float32Array(kinds.length * 7).fill(0.5), dents);
  const { mesh, index } = pieces.slotOf(2);
  const copies = new LitCopies(mesh, 'first');
  copies.show([index]);
  for (const name of ['dentPlace', 'dentPush']) {
    const [original, copy] = [mesh, copies.mesh].map(({ geometry }) => geometry.getAttribute(name));
    const at = [0, 1, 2].map((k) => original!.getComponent(index, k));
    expect(at.some((value) => value !== 0)).toBe(true);
    expect([0, 1, 2].map((k) => copy!.getComponent(0, k))).toEqual(at);
  }
  // Everything else is the same memory on the graphics card.
  expect(copies.mesh.geometry.getAttribute('position')).toBe(
    mesh.geometry.getAttribute('position'),
  );
});
