/**
 * Drawing a shape is quick, working out its soft shade is not. So a shape can be shown at once, and
 * its corners get darker in the time that is left over after each picture.
 */
import type { BufferGeometry } from 'three';
import type { OcclusionBake } from './occlusion';

const waiting = new WeakMap<BufferGeometry, OcclusionBake>();

export function shadeLater(geometry: BufferGeometry, bake: OcclusionBake): void {
  waiting.set(geometry, bake);
}

/** Works out the shade of this many vertices more. True when the shape has all of its shade. */
export function shadeMore(geometry: BufferGeometry, vertices = Infinity): boolean {
  const bake = waiting.get(geometry);
  if (!bake) return true;
  if (!bake.work(vertices)) return false;
  waiting.delete(geometry);
  const surface = geometry.getAttribute('surface');
  bake.light.forEach((light, i) => surface.setZ(i, surface.getZ(i) * light));
  surface.needsUpdate = true;
  return true;
}
