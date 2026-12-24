/**
 * A finished tree turns green for a moment: leaves grow on the foam cone from the bottom to the top,
 * then the wind takes them. The graphics card moves them, the page only tells it the time.
 */
import {
  BufferGeometry,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three';
import { createRandom } from '../../shared/random';
import type { Vec3 } from '../../shared/math';
import { CONE } from '../../spec/pieces';

/** Leaves on the player's tree. The opponent's gets the first part of them. */
const LEAVES = 64;
const OTHER_LEAVES = 40;
/** Steps around and up from one leaf to the next. Together they never form a line or a gap. */
const AROUND = 0.5698403 * 2 * Math.PI;
const UP = 0.7548777;

/** One leaf, 1 long, with a fold along its middle. */
function leafShape(): BufferGeometry {
  const rim = [
    [0, 0],
    [0.2, 0.18],
    [0.3, 0.42],
    [0.2, 0.72],
    [0, 1],
  ] as const;
  const points: number[] = [];
  const faces: number[] = [];
  for (const side of [-1, 1]) {
    const first = points.length / 3;
    for (const [x, y] of rim) points.push(side * x, y, x * 0.45, 0, y, 0);
    for (let i = 0; i < rim.length - 1; i++) {
      const o = first + i * 2;
      faces.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(points, 3));
  shape.setIndex(faces);
  return shape;
}

export class Leaves {
  readonly mesh: Mesh;
  private readonly geometry = new InstancedBufferGeometry();
  private readonly foot = { value: new Vector3() };
  private readonly time = { value: 0 };
  private readonly calm = { value: 0 };
  private readonly strength = { value: 0 };
  private readonly size = { value: 1 };

  constructor() {
    const shape = leafShape();
    this.geometry.index = shape.index;
    this.geometry.setAttribute('position', shape.getAttribute('position'));
    const random = createRandom(7);
    const seeds = new Float32Array(LEAVES * 4);
    for (let i = 0; i < LEAVES; i++) {
      // Any first part of them covers the whole cone, more thickly at its wide foot.
      const share = (i * UP) % 1;
      seeds.set([i * AROUND, 1 - Math.sqrt(1 - share * 0.94), random(), random()], i * 4);
    }
    this.geometry.setAttribute('seed', new InstancedBufferAttribute(seeds, 4));
    const material = new ShaderMaterial({
      side: 2,
      transparent: true,
      uniforms: {
        foot: this.foot,
        time: this.time,
        calm: this.calm,
        strength: this.strength,
        size: this.size,
      },
      defines: { HEIGHT: CONE.height.toFixed(4), RADIUS: CONE.radius.toFixed(4) },
      vertexShader: /* glsl */ `
        uniform vec3 foot;
        uniform float time;
        uniform float calm;
        uniform float size;
        attribute vec4 seed;
        varying vec3 vPlace;
        varying float vShade;
        varying vec2 vLeaf;
        varying float vHue;
        vec3 turn( vec3 v, vec3 axis, float angle ) {
          float c = cos( angle );
          return v * c + cross( axis, v ) * sin( angle ) + axis * dot( axis, v ) * ( 1.0 - c );
        }
        void main() {
          float start = seed.y * 0.26;
          float grown = clamp( ( time - start ) / 0.16, 0.0, 1.0 );
          float left = 1.0 - grown;
          grown = 1.0 - 2.2 * left * left * left + 1.2 * left * left;
          float leaves = 0.4 + seed.y * 0.06 + seed.z * 0.1;
          float flight = clamp( ( time - leaves ) / ( 1.0 - leaves ), 0.0, 1.0 ) * ( 1.0 - calm );
          grown = mix( grown, 1.0, calm );
          float angle = seed.x + flight * ( 0.9 + seed.w * 0.9 );
          vec3 out_ = vec3( cos( angle ), 0.0, sin( angle ) );
          vec3 side = vec3( - out_.z, 0.0, out_.x );
          float around = RADIUS * ( 1.0 - seed.y ) + 0.003;
          vec3 at = foot + out_ * around + vec3( 0.0, seed.y * HEIGHT, 0.0 );
          float away = 1.0 - pow( 1.0 - flight, 2.0 );
          at += out_ * away * ( 0.05 + 0.07 * seed.z ) * size;
          at.y += ( away * ( 0.05 + 0.06 * seed.w ) - flight * flight * 0.03 ) * size;
          float long_ = ( 0.026 + 0.012 * seed.z ) * size * grown * ( 1.0 - flight * flight );
          vec3 p = vec3( position.x, position.y, position.z ) * long_;
          // On the cone the tips point out and up. In the wind they tumble.
          float lift = 0.75 + 0.4 * seed.w;
          vec3 along = normalize( out_ * cos( lift ) + vec3( 0.0, sin( lift ), 0.0 ) );
          vec3 face = cross( side, along );
          vec3 v = side * p.x + along * p.y + face * p.z;
          v = turn( v, side, flight * ( 2.5 + 3.0 * seed.z ) );
          vPlace = at + v;
          vLeaf = position.xy;
          vHue = seed.w;
          vShade = 0.62 + 0.38 * seed.y + 0.3 * flight;
          gl_Position = projectionMatrix * viewMatrix * vec4( vPlace, 1.0 );
        }`,
      fragmentShader: /* glsl */ `
        uniform float strength;
        varying vec3 vPlace;
        varying float vShade;
        varying vec2 vLeaf;
        varying float vHue;
        void main() {
          vec3 n = normalize( cross( dFdx( vPlace ), dFdy( vPlace ) ) );
          float light = 0.72 + 0.28 * abs( dot( n, normalize( vec3( -0.52, 1.18, 0.4 ) ) ) );
          vec3 color = mix( vec3( 0.13, 0.5, 0.16 ), vec3( 0.55, 0.8, 0.2 ), vHue );
          color = mix( color, color * 1.25 + 0.05, 1.0 - smoothstep( 0.0, 0.05, abs( vLeaf.x ) ) );
          gl_FragColor = vec4( color * light * min( 1.0, vShade ), strength );
        }`,
    });
    this.mesh = new Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 38;
  }

  /**
   * `cone` is the middle of the cone on top. Far away the leaves are drawn larger, so that a tree in
   * the last container is still seen from the driver's place.
   */
  place(cone: Vec3, age: number, own: boolean, far: number, calm: boolean, strength: number): void {
    this.foot.value.set(cone[0], cone[1] - CONE.height / 2, cone[2]);
    this.time.value = age;
    this.calm.value = calm ? 1 : 0;
    this.strength.value = calm ? strength : 1;
    this.size.value = Math.min(2, Math.max(1, far / 1.3));
    this.geometry.instanceCount = own ? LEAVES : OTHER_LEAVES;
    this.mesh.visible = true;
  }

  hide(): void {
    this.mesh.visible = false;
  }

  dispose(): void {
    this.geometry.dispose();
    (this.mesh.material as ShaderMaterial).dispose();
  }
}
