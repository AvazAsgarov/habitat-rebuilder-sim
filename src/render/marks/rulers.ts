/**
 * The room between a piece and the wall as a small folding rule: its ends touch both, and it has a
 * line for every millimetre. It stands upright towards the camera, so that it can be read from low
 * down, too.
 */
import {
  AlwaysDepth,
  CustomBlending,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
} from 'three';
import type { Mark } from '../../modes/drill';

export type RoomMark = Extract<Mark, { kind: 'room' }>;

/** More than a load of three pieces can have: one on each side. */
const MOST = 6;

export class Rulers {
  /** The rules themselves, and a faint copy that shows through the wall of a container. */
  readonly meshes: readonly [clear: Mesh, faint: Mesh];
  private readonly geometry = new InstancedBufferGeometry();
  private readonly from: InstancedBufferAttribute;
  private readonly to: InstancedBufferAttribute;
  private readonly tight: InstancedBufferAttribute;
  private readonly size = { value: new Vector2(1, 1) };
  private readonly strength = { value: 0 };

  constructor() {
    const square = new PlaneGeometry(2, 2);
    this.geometry.index = square.index;
    this.geometry.setAttribute('position', square.getAttribute('position'));
    const attribute = (name: string, size: number): InstancedBufferAttribute => {
      const values = new InstancedBufferAttribute(new Float32Array(MOST * size), size);
      values.setUsage(DynamicDrawUsage);
      this.geometry.setAttribute(name, values);
      return values;
    };
    this.from = attribute('from', 3);
    this.to = attribute('to', 3);
    this.tight = attribute('tight', 1);
    this.geometry.instanceCount = 0;
    const make = (share: number, isFaint: boolean): Mesh => {
      const material = new ShaderMaterial({
        uniforms: { size: this.size, strength: this.strength },
        defines: { SHARE: share.toFixed(3) },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        depthWrite: false,
        side: DoubleSide,
        // Drawn among the solid things: after the containers and before all that must hide it.
        ...(isFaint ? { depthFunc: AlwaysDepth, blending: CustomBlending } : { transparent: true }),
      });
      const mesh = new Mesh(this.geometry, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = isFaint ? -1 : 27;
      return mesh;
    };
    this.meshes = [make(1, false), make(0.45, true)];
  }

  resize(width: number, height: number): void {
    this.size.value.set(width, height);
  }

  place(rooms: readonly RoomMark[], strength: number): void {
    this.strength.value = strength;
    const shown = strength > 0 ? rooms.slice(0, MOST) : [];
    this.geometry.instanceCount = shown.length;
    for (const mesh of this.meshes) mesh.visible = shown.length > 0;
    shown.forEach(({ from, to, tight }, i) => {
      this.from.setXYZ(i, ...from);
      this.to.setXYZ(i, ...to);
      this.tight.setX(i, tight ? 1 : 0);
    });
    for (const values of [this.from, this.to, this.tight]) values.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    for (const { material } of this.meshes) (material as ShaderMaterial).dispose();
  }
}

/** Half the width of the rule in metres, and at least in pixels. */
const HALF = 0.0045;
const LEAST = 1.9;
/** Half the least length in pixels: where a piece touches the wall there is still a red line. */
const SHORTEST = 2;
/** The rule lies on the bottom of a container. Drawn this much nearer, the bottom hides none of it. */
const NEARER = 0.006;

const VERTEX = /* glsl */ `
  uniform vec2 size;
  attribute vec3 from;
  attribute vec3 to;
  attribute float tight;
  varying vec2 vAt;
  varying float vHalf;
  flat varying float vLong;
  flat varying float vTight;
  void main() {
    vec3 way = to - from;
    vLong = length( way );
    vTight = tight;
    vec3 along = vLong > 1e-6 ? way / vLong : vec3( 1.0, 0.0, 0.0 );
    float side = position.x < 0.0 ? -1.0 : 1.0;
    vec3 end = position.x < 0.0 ? from : to;
    vec3 view = cameraPosition - end;
    float far = length( view );
    // Metres of one pixel at this distance.
    float pixel = 2.0 * far / ( projectionMatrix[ 1 ][ 1 ] * size.y );
    vHalf = max( ${HALF.toFixed(5)}, ${LEAST.toFixed(2)} * pixel );
    float edge = vHalf + 1.5 * pixel;
    float longer = max( 0.0, ${SHORTEST.toFixed(2)} * pixel - 0.5 * vLong );
    end += along * side * longer;
    vec3 across = normalize( cross( along, view ) );
    vAt = vec2( position.x < 0.0 ? -longer : vLong + longer, position.y * edge );
    vec3 point = end + across * vAt.y;
    point += normalize( cameraPosition - point ) * ${NEARER.toFixed(4)};
    vec4 nearer = projectionMatrix * viewMatrix * vec4( point, 1.0 );
    gl_Position = projectionMatrix * viewMatrix * vec4( end + across * vAt.y, 1.0 );
    // Only the depth changes, never the place in the picture.
    gl_Position.z = nearer.z / nearer.w * gl_Position.w;
  }`;

const FRAGMENT = /* glsl */ `
  uniform float strength;
  varying vec2 vAt;
  varying float vHalf;
  flat varying float vLong;
  flat varying float vTight;
  /** Lines at every so many metres, gone where they would run together. */
  float lines( float every, float thick, float pixel ) {
    // Measured from the end at the wall, like a rule that somebody pushes against it.
    float at = vLong - vAt.x;
    float d = abs( at - every * round( at / every ) );
    float half_ = max( thick, 0.5 * pixel );
    float seen = smoothstep( 3.0, 6.0, every / pixel );
    return seen * ( 1.0 - smoothstep( half_ - 0.5 * pixel, half_ + 0.5 * pixel, d ) );
  }
  void main() {
    float pixel = max( fwidth( vAt.x ), 1e-6 );
    float tall = max( fwidth( vAt.y ), 1e-6 );
    float side = abs( vAt.y );
    vec3 body = vTight > 0.5 ? vec3( 0.84, 0.10, 0.10 ) : vec3( 0.05, 0.60, 0.27 );
    float up = ( vAt.y + vHalf ) / ( 2.0 * vHalf );
    float ink = lines( 0.010, 0.00030, pixel );
    ink = max( ink, lines( 0.005, 0.00022, pixel ) * step( up, 0.62 ) );
    ink = max( ink, lines( 0.001, 0.00014, pixel ) * step( up, 0.36 ) * 0.9 );
    // White jaws at both ends.
    float jaw = max( 0.0007, 1.1 * pixel );
    float end = min( vAt.x, vLong - vAt.x );
    ink = max( ink, 1.0 - smoothstep( jaw - 0.5 * pixel, jaw + 0.5 * pixel, end ) );
    // A very short rule has no room for white, and its red matters most.
    ink *= step( 5.0 * jaw, vLong );
    float rim = smoothstep( vHalf - 1.4 * tall, vHalf - 0.4 * tall, side );
    vec3 color = mix( mix( body, vec3( 1.0 ), ink ), vec3( 1.0 ), rim * 0.9 );
    float cover = 1.0 - smoothstep( vHalf + 0.4 * tall, vHalf + 1.4 * tall, side );
    gl_FragColor = vec4( color, cover * strength * SHARE );
  }`;
