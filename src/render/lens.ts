/** Sets a camera of three.js to a pose. */
import { Matrix4, Vector3, type PerspectiveCamera } from 'three';
import type { CameraPose } from './cameras';

export function aimAt(camera: PerspectiveCamera, pose: CameraPose, aspect: number): void {
  camera.position.set(...pose.position);
  turn.lookAt(camera.position, front.set(...pose.target), above.set(...pose.up));
  camera.quaternion.setFromRotationMatrix(turn);
  camera.fov = (pose.fov * 180) / Math.PI;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[8]! -= pose.shift[0];
  camera.projectionMatrix.elements[9]! -= pose.shift[1];
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.updateMatrixWorld();
}

const front = new Vector3();
const above = new Vector3();
const turn = new Matrix4();
