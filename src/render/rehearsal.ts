/**
 * three.js translates a program for the graphics card in the middle of the picture that needs it
 * first, and the page stands still until that is done. A rehearsal takes the place of the renderer
 * and draws nothing. It only orders the programs: the driver translates them side by side, and the
 * page stays free.
 */
import type { Camera, Object3D, WebGLRenderer } from 'three';

export function rehearse(renderer: WebGLRenderer): {
  /** Give this to whoever draws. */
  readonly stand: WebGLRenderer;
  /** Settles when all programs that were ordered up to now are translated. */
  ready(): Promise<unknown>;
} {
  const orders: Promise<unknown>[] = [];
  const stand = Object.create(renderer) as WebGLRenderer;
  stand.render = (scene: Object3D, camera: Camera) =>
    void orders.push(renderer.compileAsync(scene, camera));
  return { stand, ready: () => Promise.all(orders) };
}
