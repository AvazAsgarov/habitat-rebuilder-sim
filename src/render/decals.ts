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

/** Darkest on a disc and on a line that begins in its middle. From there it fades to all sides. */
export interface Spot {
  /** Middle of the disc on the surface. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Radius of the disc. */
  readonly disc: number;
  /** Where the line goes. */
  readonly heading: number;
  readonly length: number;
  readonly halfWidth: number;
  /** How far the darkness reaches: behind the disc, ahead of the line, and beside both ends of it. */
  readonly reach: readonly [behind: number, ahead: number, first: number, last: number];
  /** How dark it is where the line begins and where it ends. */
  readonly strength: readonly [first: number, last: number];
}

export class ContactShadows {
  readonly mesh: InstancedMesh;
  /** Length and half width of the line, and radius of the disc. */
  private readonly core: InstancedBufferAttribute;
  private readonly reach: InstancedBufferAttribute;
  private readonly strength: InstancedBufferAttribute;
  private used = 0;

  constructor(private readonly capacity: number) {
    const geometry = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const numbers = (name: string, size: number): InstancedBufferAttribute => {
      const values = new InstancedBufferAttribute(new Float32Array(capacity * size), size);
      geometry.setAttribute(name, values.setUsage(DynamicDrawUsage));
      return values;
    };
    this.core = numbers('core', 3);
    this.reach = numbers('reach', 4);
    this.strength = numbers('strength', 2);
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
      vertexShader: /* glsl */ `
        attribute vec3 core;
        attribute vec4 reach;
        attribute vec2 strength;
        varying vec2 vPoint;
        varying vec3 vCore;
        varying vec4 vReach;
        varying vec2 vStrength;
        void main() {
          float side = max( max( core.y, core.z ) + reach.z, core.y + reach.w );
          vec2 from = vec2( -core.z - reach.x, -side );
          vec2 to = vec2( max( core.x + reach.y, core.z + reach.x ), side );
          vPoint = mix( from, to, position.xz * 0.5 + 0.5 );
          vCore = core;
          vReach = reach;
          vStrength = strength;
          gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4( vPoint.x, 0.0, vPoint.y, 1.0 );
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vPoint;
        varying vec3 vCore;
        varying vec4 vReach;
        varying vec2 vStrength;
        // How much is left at this share of the reach.
        float fade( vec2 share ) {
          float t = clamp( 1.0 - length( share ), 0.0, 1.0 );
          return t * t * ( 0.35 + 0.65 * t );
        }
        void main() {
          vec2 p = vPoint;
          vec2 off = p * max( 1.0 - vCore.z / max( length( p ), 1e-5 ), 0.0 );
          float disc = vStrength.x * fade( off / vReach.xz );
          float along = clamp( p.x / max( vCore.x, 1e-5 ), 0.0, 1.0 );
          float over = p.x - along * vCore.x;
          float beside = max( abs( p.y ) - vCore.y, 0.0 );
          float line = mix( vStrength.x, vStrength.y, along ) * fade( vec2(
            over / ( over < 0.0 ? vReach.x : vReach.y ),
            beside / mix( vReach.z, vReach.w, along )
          ) );
          gl_FragColor = vec4( 0.0, 0.0, 0.0, max( disc, line ) );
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
    if (this.used === this.capacity || Math.max(...spot.strength) < 0.01) return;
    const i = this.used++;
    matrix.makeRotationY(spot.heading).setPosition(spot.x, spot.y + 0.0007, spot.z);
    this.mesh.setMatrixAt(i, matrix);
    this.core.setXYZ(i, spot.length, spot.halfWidth, spot.disc);
    this.reach.setXYZW(i, ...spot.reach);
    this.strength.setXY(i, ...spot.strength);
  }

  end(): void {
    this.mesh.count = this.used;
    this.mesh.instanceMatrix.needsUpdate = true;
    for (const values of [this.core, this.reach, this.strength]) values.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as ShaderMaterial).dispose();
    this.mesh.dispose();
  }
}

const matrix = new Matrix4();
