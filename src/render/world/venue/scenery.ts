/**
 * How everything in the hall is drawn. Its light is finished before the match begins and is part of
 * its colour, so a picture needs no lamp and no shadow for it. Whatever stands between the camera
 * and the field steps aside: nobody may block the view of a match.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  OneFactor,
  ShaderMaterial,
  ZeroFactor,
  type IUniform,
} from 'three';
import type { Vec3 } from '../../../shared/math';
import { FIELD_SIZE } from '../../../spec/field';
import { daylight, sunlight } from '../daylight';

/** Points that get their soft shade in one step. */
export const POINTS = 250;
/** Brightest colour that fits into an attribute. */
const BRIGHTEST = 3;
const SUN = [1.05, 0.9, 0.68] as const;
/** The air of the hall takes a little colour away: what stands out here never beats the pieces. */
const AIR = new Color(0.74, 0.76, 0.78);
const VEIL = 0.16;

/** `free` is the share of the hall's light that reaches this point. */
export function litColor(paint: Color, at: Vec3, normal: Vec3, free: number): Vec3 {
  const day = daylight(...at, ...normal) * free;
  const sun = sunlight(at, normal) * free * free;
  const veiled = (colour: number, air: number, part: number): number =>
    colour * (day + sun * part) * (1 - VEIL) + air * VEIL;
  return [
    veiled(paint.r, AIR.r, SUN[0]),
    veiled(paint.g, AIR.g, SUN[1]),
    veiled(paint.b, AIR.b, SUN[2]),
  ];
}

/** Points with a finished colour, collected for one mesh. */
export class Lit {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly tags: number[] = [];
  private readonly indices: number[] = [];

  /** The number of the next point. */
  get next(): number {
    return this.positions.length / 3;
  }

  /** `at` is where it is drawn from, and `tag` belongs to the shader. */
  point(at: Vec3, color: Vec3, tag: readonly [number, number]): void {
    this.positions.push(...at);
    this.colors.push(...color);
    this.tags.push(...tag);
  }

  faces(indices: readonly number[], first: number): void {
    for (const index of indices) this.indices.push(first + index);
  }

  /** `tag` is a place on the floor in metres, or two small whole numbers. */
  build(tag: { readonly name: string; readonly isPlace: boolean }): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    const colors = Uint16Array.from(this.colors, (value) =>
      Math.round((Math.min(value, BRIGHTEST) / BRIGHTEST) * 65535),
    );
    geometry.setAttribute('shade', new BufferAttribute(colors, 3, true));
    const tags = tag.isPlace ? new Float32Array(this.tags) : new Uint8Array(this.tags);
    geometry.setAttribute(tag.name, new BufferAttribute(tags, 2));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    return geometry;
  }
}

/** What stands between the camera and the field goes away softly while the camera comes near. */
export const YIELD = /* glsl */ `
  /** 1 where something may stand, 0 where it would be in the way of this camera. */
  float freeAt( vec2 place ) {
    float far = max( length( cameraPosition.xz ), 0.001 );
    vec2 back = cameraPosition.xz / far;
    vec2 seen = cameraPosition.xz - place;
    float along = dot( seen, back );
    float aside = abs( seen.x * back.y - seen.y * back.x );
    float wide = 0.55 + ${(FIELD_SIZE * 0.62).toFixed(3)} * clamp( along / far, 0.0, 1.0 );
    float before = smoothstep( -0.7, -0.5, along ) * ( 1.0 - smoothstep( far - 1.2, far - 1.0, along ) );
    return 1.0 - before * ( 1.0 - smoothstep( wide - 0.05, wide + 0.15, aside ) );
  }`;

/**
 * How much of something is left decides how many samples of each pixel it covers. So it can be half
 * there without being sorted, and without a grain. The picture itself stays opaque.
 */
const FADING = {
  alphaToCoverage: true,
  blending: CustomBlending,
  ...{ blendSrc: OneFactor, blendDst: ZeroFactor },
  ...{ blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor },
} as const;
const FRAGMENT = /* glsl */ `
  varying vec3 vShade;
  varying float vFree;
  void main() {
    if ( vFree < 0.02 ) discard;
    gl_FragColor = vec4( vShade, vFree );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** Furniture: every point knows the place on the floor that decides whether it is in the way. */
export const furnitureMaterial = (): ShaderMaterial =>
  new ShaderMaterial({
    ...FADING,
    vertexShader: /* glsl */ `
      attribute vec3 shade;
      attribute vec2 place;
      varying vec3 vShade;
      varying float vFree;
      ${YIELD}
      void main() {
        vShade = shade * ${BRIGHTEST.toFixed(1)};
        vFree = freeAt( place );
        gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 );
      }`,
    fragmentShader: FRAGMENT,
  });

/** Most people in one part. With the same number for all parts they share one shader program. */
export const MOST = 24;

/** What moves a crowd: a few numbers for each person. */
export interface CrowdUniforms {
  readonly [name: string]: IUniform<Float32Array>;
  /** x, y, z on the floor and the way they look, 0 towards the drivers. */
  readonly places: IUniform<Float32Array>;
  /** x and z of the group that somebody belongs to. */
  readonly homes: IUniform<Float32Array>;
  /** Height of the hips, how far in front the neck is, height and front of the shoulders. */
  readonly frames: IUniform<Float32Array>;
  /** Sway to the side, turn of the head, lift of the arms, and how far off the floor. */
  readonly moves: IUniform<Float32Array>;
}

export const crowdMaterial = (uniforms: CrowdUniforms): ShaderMaterial =>
  new ShaderMaterial({
    ...FADING,
    uniforms: uniforms as unknown as Record<string, IUniform>,
    vertexShader: /* glsl */ `
      attribute vec3 shade;
      attribute vec2 member;
      uniform vec4 places[ ${MOST} ];
      uniform vec2 homes[ ${MOST} ];
      uniform vec4 frames[ ${MOST} ];
      uniform vec4 moves[ ${MOST} ];
      varying vec3 vShade;
      varying float vFree;
      ${YIELD}
      vec2 turned( vec2 p, float angle ) {
        float s = sin( angle );
        float c = cos( angle );
        return vec2( c * p.x + s * p.y, c * p.y - s * p.x );
      }
      void main() {
        vShade = shade * ${BRIGHTEST.toFixed(1)};
        int who = int( member.x );
        vec4 stand = places[ who ];
        vec4 frame = frames[ who ];
        vec4 move = moves[ who ];
        vec3 p = position;
        if ( member.y == 2.0 ) p.xz = turned( p.xz - vec2( 0.0, frame.y ), move.y ) + vec2( 0.0, frame.y );
        if ( member.y > 2.0 ) {
          p.yz = turned( p.yz - frame.zw, move.z ) + frame.zw;
          // Hands that are up go apart: the left arm is number 3 and the right one 4.
          p.x += ( 7.0 - 2.0 * member.y ) * 0.32 * max( 0.0, p.y - frame.z ) * min( move.z, 1.0 );
        }
        if ( member.y > 0.0 ) p.xy = turned( p.xy - vec2( 0.0, frame.x ), move.x ) + vec2( 0.0, frame.x );
        p.y += move.w;
        p.xz = turned( p.xz, stand.w );
        gl_Position = projectionMatrix * viewMatrix * vec4( p + stand.xyz, 1.0 );
        vFree = freeAt( homes[ who ] );
        if ( vFree <= 0.0 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
      }`,
    fragmentShader: FRAGMENT,
  });
