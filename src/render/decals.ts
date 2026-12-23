/**
 * Soft dark spots where things come close to the ground. A shadow map cannot show the dim light in
 * the last centimetre above a surface; without it everything seems to float.
 */
import {
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';

export interface Spot {
  /** Middle of the spot on the surface. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Half size of the thing above, along its own forward and side axis. */
  readonly halfX: number;
  readonly halfZ: number;
  readonly heading: number;
  /** How far the darkness reaches beyond the thing. */
  readonly blur: number;
  readonly strength: number;
  readonly round: boolean;
}

export class ContactShadows {
  readonly mesh: InstancedMesh;
  private readonly shape: InstancedBufferAttribute;
  private readonly look: InstancedBufferAttribute;
  private used = 0;

  constructor(private readonly capacity: number) {
    const geometry = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.shape = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.look = new InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
    this.shape.setUsage(DynamicDrawUsage);
    this.look.setUsage(DynamicDrawUsage);
    geometry.setAttribute('shape', this.shape);
    geometry.setAttribute('look', this.look);
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
      vertexShader: /* glsl */ `
        attribute vec4 shape;
        attribute vec2 look;
        varying vec2 vPoint;
        varying vec3 vShape;
        varying vec2 vLook;
        void main() {
          vec2 reach = shape.xy + shape.z;
          vPoint = position.xz * reach;
          vShape = shape.xyz;
          vLook = look;
          gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4( position.x * reach.x, 0.0, position.z * reach.y, 1.0 );
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vPoint;
        varying vec3 vShape;
        varying vec2 vLook;
        void main() {
          // Distance to the outline: negative inside.
          float d = vLook.y > 0.5
            ? length( vPoint ) - vShape.x
            : length( max( abs( vPoint ) - vShape.xy, 0.0 ) );
          float t = clamp( 1.0 - max( d, 0.0 ) / vShape.z, 0.0, 1.0 );
          gl_FragColor = vec4( 0.0, 0.0, 0.0, vLook.x * t * t * ( 0.35 + 0.65 * t ) );
        }`,
    });
    this.mesh = new InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
  }

  begin(): void {
    this.used = 0;
  }

  add(spot: Spot): void {
    if (this.used === this.capacity || spot.strength < 0.01) return;
    const i = this.used++;
    matrix.makeRotationY(spot.heading).setPosition(spot.x, spot.y + 0.0007, spot.z);
    this.mesh.setMatrixAt(i, matrix);
    this.shape.setXYZW(i, spot.halfX, spot.halfZ, spot.blur, 0);
    this.look.setXY(i, spot.strength, spot.round ? 1 : 0);
  }

  end(): void {
    this.mesh.count = this.used;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.shape.needsUpdate = true;
    this.look.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as ShaderMaterial).dispose();
    this.mesh.dispose();
  }
}

const matrix = new Matrix4();
