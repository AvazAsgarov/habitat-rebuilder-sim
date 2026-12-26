/**
 * Shows where the hand will come down: a thin ring on the surface there and a fine line along its
 * way. Light core, dark edge, so it can be seen on foam, plastic, rubber and mat alike.
 */
import {
  AlwaysDepth,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { Vec3 } from '../shared/math';

const RING_VERTEX = /* glsl */ `
  varying vec2 vPoint;
  uniform float radius;
  void main() {
    vPoint = position.xz * radius * 1.5;
    gl_Position = projectionMatrix * modelViewMatrix * vec4( vPoint.x, 0.0, vPoint.y, 1.0 );
  }`;
const RING_FRAGMENT = /* glsl */ `
  varying vec2 vPoint;
  uniform float radius;
  uniform float strength;
  void main() {
    float r = length( vPoint );
    float pixel = fwidth( r );
    float d = abs( r - radius );
    float half_ = max( 0.0009, pixel * 0.75 );
    float core = 1.0 - smoothstep( half_, half_ + pixel, d );
    float edge = 1.0 - smoothstep( half_ + pixel * 0.5, half_ * 2.6 + pixel * 1.6, d );
    float dot_ = 1.0 - smoothstep( 0.0016, 0.0016 + pixel, r );
    vec3 color = mix( vec3( 0.03, 0.05, 0.08 ), vec3( 1.0, 0.98, 0.93 ), max( core, dot_ ) );
    float alpha = max( max( core, dot_ * 0.9 ), edge * 0.62 );
    gl_FragColor = vec4( color, alpha * strength );
  }`;

/** Seconds in which the ring has done most of the way to another size. */
const GROWS_IN = 0.058;

/** Pieces of the line, so that it can follow the bend of the way down. */
const SEGMENTS = 16;

export interface Aim {
  /** Lower end of the hand, or of the piece it holds, now. */
  readonly from: Vec3;
  /** The same point halfway down. */
  readonly middle: Vec3;
  /** Where it arrives, on top of what lies there. */
  readonly to: Vec3;
  readonly ring: {
    readonly radius: number;
    readonly height: number;
    /** Rise of the ground per metre along z. */
    readonly slope: number;
  };
}

export class AimGuide {
  readonly group = new Group();
  private readonly size = { value: new Vector2(1, 1) };
  private readonly radius = { value: 0.03 };
  private readonly from = { value: new Vector3() };
  private readonly bend = { value: new Vector3() };
  private readonly to = { value: new Vector3() };
  private readonly clear = { value: 1 };
  private readonly faint = { value: 0 };
  private readonly ring: Mesh;
  private readonly ghost: Mesh;
  private readonly line: Mesh;

  constructor() {
    const plane = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const ringMaterial = (strength: { value: number }, ghost: boolean): ShaderMaterial =>
      new ShaderMaterial({
        uniforms: { radius: this.radius, strength },
        vertexShader: RING_VERTEX,
        fragmentShader: RING_FRAGMENT,
        transparent: true,
        depthWrite: false,
        ...(ghost ? { depthFunc: AlwaysDepth } : {}),
      });
    this.ring = new Mesh(plane, ringMaterial(this.clear, false));
    // Faint where a bin wall or the claw hides it, so that it never disappears.
    this.ghost = new Mesh(plane, ringMaterial(this.faint, true));
    const strip = new BufferGeometry();
    const corners = Array.from({ length: SEGMENTS + 1 }, (_, i) => [
      ...[-1, i / SEGMENTS, 0],
      ...[1, i / SEGMENTS, 0],
    ]).flat();
    const faces = Array.from({ length: SEGMENTS }, (_, i) =>
      [0, 1, 3, 0, 3, 2].map((corner) => 2 * i + corner),
    ).flat();
    strip.setAttribute('position', new Float32BufferAttribute(corners, 3));
    strip.setIndex(faces);
    this.line = new Mesh(
      strip,
      new ShaderMaterial({
        uniforms: { from: this.from, bend: this.bend, to: this.to, size: this.size },
        transparent: true,
        depthWrite: false,
        side: 2,
        vertexShader: /* glsl */ `
          uniform vec3 from;
          uniform vec3 bend;
          uniform vec3 to;
          uniform vec2 size;
          varying float vSide;
          varying float vAlong;
          vec4 way( float t ) {
            vec3 point = mix( mix( from, bend, t ), mix( bend, to, t ), t );
            return projectionMatrix * viewMatrix * vec4( point, 1.0 );
          }
          void main() {
            vec4 p = way( position.y );
            vec4 a = way( position.y - 0.02 );
            vec4 b = way( position.y + 0.02 );
            vec2 along = ( b.xy / b.w - a.xy / a.w ) * size;
            vec2 across = length( along ) > 0.001 ? normalize( vec2( - along.y, along.x ) ) : vec2( 1.0, 0.0 );
            // Four pixels wide including the soft dark edge.
            p.xy += across * position.x * 4.0 / size * p.w;
            vSide = position.x;
            vAlong = position.y;
            gl_Position = p;
          }`,
        fragmentShader: /* glsl */ `
          varying float vSide;
          varying float vAlong;
          void main() {
            float d = abs( vSide );
            float core = 1.0 - smoothstep( 0.18, 0.42, d );
            float edge = 1.0 - smoothstep( 0.3, 1.0, d );
            vec3 color = mix( vec3( 0.03, 0.05, 0.08 ), vec3( 1.0, 0.98, 0.93 ), core );
            gl_FragColor = vec4( color, max( core * 0.8, edge * 0.4 ) * smoothstep( 0.0, 0.08, vAlong ) );
          }`,
      }),
    );
    this.ghost.renderOrder = 28;
    this.ring.renderOrder = 29;
    this.line.renderOrder = 30;
    for (const mesh of [this.ghost, this.ring, this.line]) {
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

  resize(width: number, height: number): void {
    this.size.value.set(width, height);
  }

  /** `dt`: the seconds since the last picture. */
  place({ from, middle, to, ring }: Aim, dt: number): void {
    const y = ring.height + 0.0012;
    for (const mesh of [this.ring, this.ghost]) {
      mesh.position.set(to[0], y, to[2]);
      mesh.rotation.x = -Math.atan(ring.slope);
    }
    this.radius.value += (ring.radius - this.radius.value) * (1 - Math.exp(-dt / GROWS_IN));
    this.from.value.set(...from);
    this.to.value.set(...to);
    // The control point with which the curve runs through the middle.
    this.bend.value.set(...middle).multiplyScalar(2);
    this.bend.value.addScaledVector(this.from.value, -0.5).addScaledVector(this.to.value, -0.5);
    // The last centimetre needs no guide: the hand itself hides the ring.
    const open = Math.min(1, Math.max(0, (from[1] - to[1] - 0.004) / 0.02));
    this.clear.value = 0.95 * open;
    this.faint.value = 0.5 * open;
    this.line.visible = open > 0;
  }

  dispose(): void {
    this.ring.geometry.dispose();
    this.line.geometry.dispose();
    for (const mesh of [this.ring, this.ghost, this.line])
      (mesh.material as ShaderMaterial).dispose();
  }
}
