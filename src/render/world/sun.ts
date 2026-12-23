/** The one light that casts shadows: soft daylight from the windows on the drivers' left. */
import { DirectionalLight, Object3D, OrthographicCamera, Vector3 } from 'three';
import { FIELD_SIZE, MAT_THICKNESS } from '../../spec/field';
import { SUN } from '../shade/palette';

const TOWARDS_LIGHT = new Vector3(...SUN).normalize();
const DISTANCE = 5;
/** Tallest thing in the field: a robot with its arm up. */
const HEIGHT = 0.62;

export function buildSun(): { light: DirectionalLight; target: Object3D } {
  const light = new DirectionalLight(0xfff6ea, 2.05);
  light.position.copy(TOWARDS_LIGHT).multiplyScalar(DISTANCE);
  light.castShadow = true;
  light.shadow.autoUpdate = false;
  light.shadow.bias = -0.00025;
  light.shadow.normalBias = 0.0022;
  fitShadow(light.shadow.camera);
  return { light, target: light.target };
}

/** Turns and crops the light's camera so that the shadow map covers the field and nothing else. */
function fitShadow(camera: OrthographicCamera): void {
  const half = FIELD_SIZE / 2;
  const corners: Vector3[] = [];
  for (const x of [-half, half]) {
    for (const z of [-half, half]) {
      for (const y of [-MAT_THICKNESS, HEIGHT]) {
        // Things up in the air stand inside the walls, only the ground reaches the edge.
        const k = y > 0 ? 0.93 : 1;
        corners.push(new Vector3(x * k, y, z * k));
      }
    }
  }
  const forward = TOWARDS_LIGHT.clone().negate();
  let best = { area: Infinity, up: new Vector3(0, 0, -1), box: [0, 0, 0, 0, 0, 0] };
  for (let i = 0; i < 90; i++) {
    const angle = (i / 90) * Math.PI;
    const up = new Vector3(Math.sin(angle), 0, -Math.cos(angle));
    const right = new Vector3().crossVectors(forward, up).normalize();
    const top = new Vector3().crossVectors(right, forward).normalize();
    const along = (axis: Vector3): [number, number] => {
      const values = corners.map((corner) => corner.dot(axis));
      return [Math.min(...values), Math.max(...values)];
    };
    const [x0, x1] = along(right);
    const [y0, y1] = along(top);
    const [z0, z1] = along(forward);
    const area = Math.max(x1 - x0, y1 - y0);
    if (area < best.area) best = { area, up, box: [x0, x1, y0, y1, z0, z1] };
  }
  const [x0, x1, y0, y1, z0, z1] = best.box as [number, number, number, number, number, number];
  camera.up.copy(best.up);
  camera.left = x0;
  camera.right = x1;
  camera.bottom = y0;
  camera.top = y1;
  camera.near = DISTANCE + z0 - 0.02;
  camera.far = DISTANCE + z1 + 0.02;
  camera.updateProjectionMatrix();
}
