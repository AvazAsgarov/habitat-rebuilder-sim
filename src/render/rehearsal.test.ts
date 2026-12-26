import { PerspectiveCamera, Scene, type WebGLRenderer } from 'three';
import { expect, it, vi } from 'vitest';
import { rehearse } from './rehearsal';

it('orders the programs of a drawing without drawing it', async () => {
  let translate = (): void => {};
  const real = {
    autoClear: true,
    render: vi.fn(),
    compileAsync: vi.fn(() => new Promise<void>((done) => (translate = done))),
  };
  const { stand, ready } = rehearse(real as unknown as WebGLRenderer);
  const [scene, camera] = [new Scene(), new PerspectiveCamera()];
  stand.autoClear = false;
  stand.render(scene, camera);
  expect(real.compileAsync).toHaveBeenCalledWith(scene, camera);
  expect(real.render).not.toHaveBeenCalled();
  expect(real.autoClear, 'what the drawing sets is not left behind').toBe(true);

  let isReady = false;
  const wait = ready().then(() => (isReady = true));
  await Promise.resolve();
  expect(isReady).toBe(false);
  translate();
  await wait;
});
