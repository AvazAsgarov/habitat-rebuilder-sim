/** The windows of the sports hall, and the sunlight that falls through them on the floor. */
import type { Vec3 } from '../../shared/math';
import type { Recipe } from '../shade/baker';
import { SUN } from '../shade/palette';

/** Inside of the hall in metres, field in the middle. */
export const HALL = { minX: -11.5, maxX: 13, minZ: -9.5, maxZ: 13, top: 7.6 } as const;

/** A large window: a rectangle on the left or the back wall. */
export interface Pane {
  readonly corner: Vec3;
  readonly along: Vec3;
  readonly height: number;
  readonly normal: Vec3;
  readonly width: number;
}

/** The sun stands on the left, so only these windows let it in. */
const LEFT = { count: 5, first: 10.9, step: 4.15, sill: 1.75, width: 3.45, height: 4.6 } as const;
/** Two upright bars and a crossbar at this share of the height divide every window. */
export const BARS = { across: 3, crossbar: 0.32, width: 0.07 } as const;

export const WINDOWS: readonly Pane[] = [
  ...Array.from({ length: LEFT.count }, (_, i): Pane => ({
    corner: [HALL.minX, LEFT.sill, LEFT.first - i * LEFT.step],
    along: [0, 0, -1],
    width: LEFT.width,
    height: LEFT.height,
    normal: [1, 0, 0],
  })),
  ...Array.from({ length: 5 }, (_, i): Pane => ({
    corner: [-10.4 + i * 4.75, 1.75, HALL.minZ],
    along: [1, 0, 0],
    width: 3.5,
    height: 4.4,
    normal: [0, 0, 1],
  })),
];

/**
 * The beams come from the side of the sun that casts the shadows of the robots, but lower, like
 * late in the afternoon. From the height of that sun they would end seven metres before the field.
 */
export const RISE = 0.56;
/** Metres along the wall for each metre away from it. */
export const TURN = SUN[2] / -SUN[0];

const f = (value: number): string => value.toFixed(5);

/** GLSL of `float beam( vec2 p )`: the share of the sun that reaches the floor at p = (x, z). */
export const BEAM = /* glsl */ `
  /** 1 inside a band of this half width, 0 outside, with an edge as soft as the sun makes it. */
  float band( float d, float halfWidth, float soft ) {
    return 1.0 - smoothstep( halfWidth - soft, halfWidth + soft, abs( d ) );
  }
  /** Light behind a bar. Far from the window the sun is wider than the bar and shines past it. */
  float behind( float d, float soft ) {
    return 1.0 - min( 1.0, ${f(BARS.width)} / ( 2.0 * soft ) ) * band( d, ${f(BARS.width / 2)}, soft );
  }
  float beam( vec2 p ) {
    float away = p.x - ( ${f(HALL.minX)} );
    // Where the ray to the sun goes through the wall, seen from the middle of the nearest window.
    float up = away * ${f(RISE)} - ${f(LEFT.sill + LEFT.height / 2)};
    float along = p.y + away * ${f(TURN)} - ${f(LEFT.first - LEFT.width / 2)};
    along += ${f(LEFT.step)} * clamp( floor( 0.5 - along / ${f(LEFT.step)} ), 0.0, ${f(LEFT.count - 1)} );
    float soft = 0.015 + 0.0045 * away;
    float light = band( along, ${f(LEFT.width / 2)}, soft ) * band( up, ${f(LEFT.height / 2)}, soft );
    light *= behind( abs( along ) - ${f(LEFT.width / BARS.across / 2)}, soft );
    return light * behind( up - ${f(LEFT.height * (BARS.crossbar - 0.5))}, soft );
  }`;

/** The beams on the whole floor of the hall: brightness 1 in the sun, 0 beside it. */
export const BEAMS: Recipe = {
  width: 1024,
  size: [HALL.maxX - HALL.minX, HALL.maxZ - HALL.minZ],
  once: true,
  glsl: /* glsl */ `${BEAM}
    float relief( vec2 p ) { return 0.0; }
    vec2 tone( vec2 p ) { return vec2( beam( p + vec2( ${f(HALL.minX)}, ${f(HALL.minZ)} ) ), 0.5 ); }`,
};
