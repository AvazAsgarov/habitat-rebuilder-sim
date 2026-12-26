/**
 * One physically based material for everything in the field, extended with what the scene needs:
 * roughness, metalness and occlusion per vertex, packed relief textures and baked floor shading.
 */
import {
  MeshStandardMaterial,
  ShaderChunk,
  type MeshStandardMaterialParameters,
  type Texture,
} from 'three';
import type { Vec3 } from '../../shared/math';
import { DENT, DENT_SLOPE } from './dent.glsl';

export interface SurfaceOptions {
  /** Reads the `surface` attribute written by Sculpt: roughness, metalness, occlusion. */
  readonly perVertex?: boolean;
  /** Packed relief: normal x and y, brightness, roughness (0.5 leaves it alone). */
  readonly relief?: Texture;
  readonly reliefStrength?: number;
  /** A second, finer relief that repeats faster. */
  readonly detail?: Texture;
  readonly detailScale?: number;
  readonly detailStrength?: number;
  /**
   * Baked light on the ground, looked up by floor position: b = occlusion, a = direct sun as a share
   * of FLOOR_SUN.
   */
  readonly floorShade?: Texture;
  /** For things that stand on the ground: takes only the shadow of the rails. */
  readonly sunOnly?: boolean;
  /** Foam: gives way where the instance attributes `dentPlace` and `dentPush` say. */
  readonly dents?: boolean;
  /** Edge length in metres of the square that `floorShade` covers. */
  readonly floorShadeSize?: number;
  /** With `floorShade`: where the sun falls through the windows (b), over this part of the floor. */
  readonly beams?: {
    readonly map: Texture;
    readonly area: Readonly<Record<'minX' | 'maxX' | 'minZ' | 'maxZ', number>>;
    /** Direct sun beside the beams and in them; 1 is the normal sun. */
    readonly beside: Vec3;
    readonly within: Vec3;
  };
}

/** The brightest sun in `floorShade`: a little more than the normal sun of 1, where a beam falls. */
export const FLOOR_SUN = 1.4;

const float = (value: number): string => value.toFixed(6);
const vector = (values: readonly number[]): string =>
  `vec${values.length}( ${values.map(float).join(', ')} )`;

const beamConstants = ({
  area,
  beside,
  within,
}: NonNullable<SurfaceOptions['beams']>): string[] => [
  `const vec2 BEAMS_FROM = ${vector([area.minX, area.minZ])};`,
  `const vec2 BEAMS_SIZE = ${vector([area.maxX - area.minX, area.maxZ - area.minZ])};`,
  `const vec3 BESIDE_BEAMS = ${vector(beside)};`,
  `const vec3 WITHIN_BEAMS = ${vector(within)};`,
];

/**
 * Soft shadow edges without noise: nine filtered samples weighted as a 5 x 5 tent
 * (Castano, "Shadow Mapping Summary"), instead of the five rotated samples of three.js.
 */
const SOFT_SHADOW = /* glsl */ `
	vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
	vec2 grid = shadowCoord.xy * shadowMapSize + 0.5;
	vec2 base = floor( grid );
	vec2 st = grid - base;
	base = ( base - 0.5 ) * texelSize;
	vec2 w0 = 4.0 - 3.0 * st;
	vec2 w2 = 1.0 + 3.0 * st;
	vec2 o0 = ( ( 3.0 - 2.0 * st ) / w0 - 2.0 ) * texelSize;
	vec2 o1 = ( ( 3.0 + st ) / 7.0 ) * texelSize;
	vec2 o2 = ( st / w2 + 2.0 ) * texelSize;
	#define TAP( w, x, y ) w * texture( shadowMap, vec3( base + vec2( x, y ), shadowCoord.z ) )
	shadow = TAP( w0.x * w0.y, o0.x, o0.y ) + TAP( 7.0 * w0.y, o1.x, o0.y ) + TAP( w2.x * w0.y, o2.x, o0.y )
		+ TAP( w0.x * 7.0, o0.x, o1.y ) + TAP( 49.0, o1.x, o1.y ) + TAP( w2.x * 7.0, o2.x, o1.y )
		+ TAP( w0.x * w2.y, o0.x, o2.y ) + TAP( 7.0 * w2.y, o1.x, o2.y ) + TAP( w2.x * w2.y, o2.x, o2.y );
	shadow /= 144.0;
`;
export const SHADOW_PATTERN = /vec2 texelSize = [\s\S]*?\* 0\.2;/;

/** Replaces one include and fails loudly when a three.js update renames it. */
function swap(source: string, chunk: string, text: string): string {
  const include = `#include <${chunk}>`;
  if (!source.includes(include)) throw new Error(`Shader part not found: ${chunk}`);
  return source.replace(include, () => text);
}

export function surfaceMaterial(
  parameters: MeshStandardMaterialParameters,
  options: SurfaceOptions = {},
): MeshStandardMaterial {
  const material = new MeshStandardMaterial(parameters);
  const { perVertex, relief, detail, floorShade, beams } = options;
  const defines = [
    perVertex && '#define PER_VERTEX',
    relief && '#define RELIEF',
    detail && '#define DETAIL',
    floorShade && '#define FLOOR_SHADE',
    options.sunOnly && '#define SUN_ONLY',
    beams && '#define BEAMS',
    options.dents && '#define DENTS',
  ]
    .filter(Boolean)
    .join('\n');
  const constants = [
    `const float RELIEF_STRENGTH = ${float(options.reliefStrength ?? 1)};`,
    `const float DETAIL_SCALE = ${float(options.detailScale ?? 1)};`,
    `const float DETAIL_STRENGTH = ${float(options.detailStrength ?? 1)};`,
    `const float FLOOR_SHADE_SIZE = ${float(options.floorShadeSize ?? 1)};`,
    `const float FLOOR_SUN = ${float(FLOOR_SUN)};`,
    ...(beams ? beamConstants(beams) : []),
  ].join('\n');

  material.customProgramCacheKey = () => defines + constants;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      reliefMap: { value: relief ?? null },
      detailMap: { value: detail ?? null },
      floorShadeMap: { value: floorShade ?? null },
      beamsMap: { value: beams?.map ?? null },
    });
    let vertex = `${defines}\n${constants}\n${shader.vertexShader}`;
    vertex = swap(
      vertex,
      'common',
      /* glsl */ `#include <common>
      #ifdef PER_VERTEX
        attribute vec3 surface;
        varying vec3 vSurface;
      #endif
      #ifdef RELIEF
        varying vec2 vReliefUv;
      #endif
      #ifdef FLOOR_SHADE
        varying vec2 vFloorUv;
      #endif
      #ifdef BEAMS
        varying vec2 vBeamsUv;
      #endif
      #ifdef DENTS
        attribute vec3 dentPlace;
        attribute vec3 dentPush;
        varying vec3 vFoam;
        flat varying vec3 vDentPlace;
        flat varying vec3 vDentPush;
        ${DENT}
      #endif`,
    );
    vertex = swap(
      vertex,
      'begin_vertex',
      /* glsl */ `#include <begin_vertex>
      #ifdef PER_VERTEX
        vSurface = surface;
      #endif
      #ifdef RELIEF
        vReliefUv = uv;
      #endif
      #ifdef FLOOR_SHADE
        vec2 floorAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;
        vFloorUv = floorAt / FLOOR_SHADE_SIZE + 0.5;
        #ifdef BEAMS
          vBeamsUv = ( floorAt - BEAMS_FROM ) / BEAMS_SIZE;
        #endif
      #endif
      #ifdef DENTS
        vFoam = position;
        vDentPlace = dentPlace;
        vDentPush = dentPush;
        float deep = length( dentPush );
        if ( deep > 0.0 ) transformed += dentPush / deep * dentAt( position, dentPlace, dentPush );
      #endif`,
    );
    // The map of the shadows knows no dents. Without this the foam would shade its own dent.
    vertex = swap(
      vertex,
      'worldpos_vertex',
      /* glsl */ `
      #ifdef DENTS
        transformed = position;
      #endif
      #include <worldpos_vertex>`,
    );
    shader.vertexShader = vertex;

    let fragment = `${defines}\n${constants}\n${shader.fragmentShader}`;
    fragment = swap(
      fragment,
      'common',
      /* glsl */ `#include <common>
      #ifdef PER_VERTEX
        varying vec3 vSurface;
      #endif
      #ifdef RELIEF
        varying vec2 vReliefUv;
        uniform sampler2D reliefMap;
        uniform sampler2D detailMap;
      #endif
      #ifdef FLOOR_SHADE
        varying vec2 vFloorUv;
        uniform sampler2D floorShadeMap;
      #endif
      #ifdef BEAMS
        varying vec2 vBeamsUv;
        uniform sampler2D beamsMap;
      #endif
      #ifdef DENTS
        varying vec3 vFoam;
        flat varying vec3 vDentPlace;
        flat varying vec3 vDentPush;
        ${DENT}
      #endif`,
    );
    fragment = swap(
      fragment,
      'map_fragment',
      /* glsl */ `
      float occlusion = 1.0;
      #ifdef PER_VERTEX
        occlusion *= vSurface.z;
      #endif
      #ifdef FLOOR_SHADE
        vec4 ground = texture2D( floorShadeMap, vFloorUv );
        #ifndef SUN_ONLY
          occlusion *= ground.b;
        #endif
      #endif
      #ifdef RELIEF
        vec4 relief = texture2D( reliefMap, vReliefUv );
        vec2 slope = ( relief.xy * 2.0 - 1.0 ) * RELIEF_STRENGTH;
        #ifdef DETAIL
          vec4 fine = texture2D( detailMap, vReliefUv * DETAIL_SCALE );
          slope += ( fine.xy * 2.0 - 1.0 ) * DETAIL_STRENGTH;
          diffuseColor.rgb *= mix( 1.0, fine.b, DETAIL_STRENGTH );
        #endif
        diffuseColor.rgb *= relief.b;
      #endif`,
    );
    fragment = swap(
      fragment,
      'roughnessmap_fragment',
      /* glsl */ `
      float roughnessFactor = roughness;
      #ifdef PER_VERTEX
        roughnessFactor *= vSurface.x;
      #endif
      #ifdef RELIEF
        roughnessFactor *= relief.a * 2.0;
      #endif`,
    );
    fragment = swap(
      fragment,
      'metalnessmap_fragment',
      /* glsl */ `
      float metalnessFactor = metalness;
      #ifdef PER_VERTEX
        metalnessFactor *= vSurface.y;
      #endif`,
    );
    fragment = swap(
      fragment,
      'normal_fragment_maps',
      /* glsl */ `
      #ifdef DENTS
        ${DENT_SLOPE}
      #endif
      #ifdef RELIEF
      {
        // Tangent frame from the texture coordinates (Mikkelsen, "Bump Mapping Unparametrized Surfaces").
        vec3 q0 = dFdx( - vViewPosition );
        vec3 q1 = dFdy( - vViewPosition );
        vec2 st0 = dFdx( vReliefUv );
        vec2 st1 = dFdy( vReliefUv );
        vec3 q1perp = cross( q1, normal );
        vec3 q0perp = cross( normal, q0 );
        vec3 T = q1perp * st0.x + q0perp * st1.x;
        vec3 B = q1perp * st0.y + q0perp * st1.y;
        float size = max( dot( T, T ), dot( B, B ) );
        float unit = size == 0.0 ? 0.0 : inversesqrt( size );
        normal = normalize( normal + ( T * slope.x + B * slope.y ) * unit );
      }
      #endif`,
    );
    // Light that bounces between coloured walls keeps their colour (Jimenez et al. 2016).
    fragment = swap(
      fragment,
      'aomap_fragment',
      /* glsl */ `
      vec3 bounceA = 2.0404 * diffuseColor.rgb - 0.3324;
      vec3 bounceB = - 4.7951 * diffuseColor.rgb + 0.6417;
      vec3 bounceC = 2.7552 * diffuseColor.rgb + 0.6903;
      reflectedLight.indirectDiffuse *= max( vec3( occlusion ), ( ( occlusion * bounceA + bounceB ) * occlusion + bounceC ) * occlusion );
      reflectedLight.indirectSpecular *= mix( occlusion * occlusion, 1.0, 0.15 );
      #ifdef FLOOR_SHADE
        vec3 sun = vec3( ground.a * FLOOR_SUN );
        #ifdef BEAMS
          sun *= mix( BESIDE_BEAMS, WITHIN_BEAMS, texture2D( beamsMap, vBeamsUv ).b );
        #endif
        reflectedLight.directDiffuse *= sun;
        reflectedLight.directSpecular *= sun;
      #endif`,
    );
    fragment = swap(
      fragment,
      'shadowmap_pars_fragment',
      ShaderChunk.shadowmap_pars_fragment.replace(SHADOW_PATTERN, () => SOFT_SHADOW),
    );
    shader.fragmentShader = fragment;
  };
  return material;
}
