/**
 * Lets a chain run without drawing it anew for every picture. Its links look the same again after a
 * pair of them has passed. The graphics card knows three places on this way and blends between them.
 */
import type { BufferGeometry, Mesh } from 'three';
import type { Run } from './types';

/** Links that have passed at each of the places. */
const PLACES = [0, 1, 2] as const;

/** `draw` gets the number of links that the chain has run. */
export function running(draw: (turned: number) => BufferGeometry): BufferGeometry {
  const [start, ...later] = PLACES.map(draw) as [BufferGeometry, ...BufferGeometry[]];
  start.morphAttributes = {
    position: later.map((shape) => shape.getAttribute('position')),
    normal: later.map((shape) => shape.getAttribute('normal')),
  };
  return start;
}

/** `angle` is how far what it runs with has turned around the z axis, in radians. */
export function runChain({ morphTargetInfluences: shares }: Mesh, run: Run, angle: number): void {
  const pairs = (run.pairs * angle) / (2 * Math.PI);
  const links = 2 * (pairs - Math.floor(pairs));
  shares![0] = 1 - Math.abs(links - 1);
  shares![1] = Math.max(0, links - 1);
}
