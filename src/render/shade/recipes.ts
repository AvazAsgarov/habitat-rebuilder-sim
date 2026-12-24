/** What the surfaces are made of. All lengths are metres; see materials.md for the real products. */
import {
  BUMPER,
  CONTAINER,
  CONTAINER_SPOTS,
  FIELD_SIZE,
  MAT_TILE,
  WALL_HEIGHT,
  WALL_THICKNESS,
} from '../../spec/field';
import { BEAM } from '../world/windows';
import type { Recipe } from './baker';
import { SUN } from './palette';
import { FLOOR_SUN } from './surface';

const f = (value: number): string => value.toFixed(6);

/** Two by two foam tiles with dovetail teeth. Each tile has its own shade, like cut foam has. */
export const MAT: Recipe = {
  width: 2048,
  size: [2 * MAT_TILE, 2 * MAT_TILE],
  glsl: /* glsl */ `
    const float TILE = ${f(MAT_TILE)};
    const float PITCH = TILE / 12.0;
    const float TOOTH = 0.0068;
    float halfWidth( float y ) { return PITCH * 0.25 + y * 0.42; }
    /** Distance to a seam that runs along t, and the side of it. */
    vec2 seam( float t, float y ) {
      float x = abs( fract( t / PITCH ) - 0.5 ) * PITCH;
      float top = halfWidth( TOOTH );
      float foot = halfWidth( - TOOTH );
      vec2 q = vec2( x, y );
      float d = segment( q, vec2( - 0.001, TOOTH ), vec2( top, TOOTH ) );
      d = min( d, segment( q, vec2( top, TOOTH ), vec2( foot, - TOOTH ) ) );
      d = min( d, segment( q, vec2( foot, - TOOTH ), vec2( PITCH * 0.5 + 0.001, - TOOTH ) ) );
      float side = y > TOOTH ? 1.0 : y < - TOOTH ? 0.0 : x < halfWidth( y ) ? 0.0 : 1.0;
      return vec2( d, side );
    }
    /** Distance to the nearest seam and the tile's column and row. */
    vec3 tile( vec2 p ) {
      vec2 line = floor( p / TILE + 0.5 );
      vec2 across = p - line * TILE;
      vec2 a = seam( p.y, across.x );
      vec2 b = seam( p.x, across.y );
      return vec3( min( a.x, b.x ), mod( line.x - 1.0 + a.y, 2.0 ), mod( line.y - 1.0 + b.y, 2.0 ) );
    }
    float relief( vec2 p ) {
      float d = tile( p ).x;
      return - 0.0011 * ( 1.0 - smoothstep( 0.0002, 0.0021, d ) ) - 0.0005 * exp( - d / 0.006 )
        + 0.0009 * clouds( p / SIZE * 9.0, ivec2( 9 ), 5u );
    }
    vec2 tone( vec2 p ) {
      vec3 t = tile( p );
      float own = t.y < 0.5 ? ( t.z < 0.5 ? 0.965 : 0.925 ) : ( t.z < 0.5 ? 0.905 : 0.95 );
      float groove = mix( 0.42, 1.0, smoothstep( 0.0001, 0.0016, t.x ) );
      float worn = 0.965 + 0.07 * ( clouds( p / SIZE * 5.0, ivec2( 5 ), 11u ) - 0.5 );
      return vec2( own * groove * worn, 0.47 + 0.05 * clouds( p / SIZE * 7.0, ivec2( 7 ), 23u ) );
    }`,
};

/** Fine pebble grain of EVA foam and moulded rubber. */
export const GRAIN_SIZE = 0.066;
export const GRAIN: Recipe = {
  width: 512,
  size: [GRAIN_SIZE, GRAIN_SIZE],
  glsl: /* glsl */ `
    float edge( vec2 p ) {
      vec3 c = cells( p / SIZE * 40.0, ivec2( 40 ), 0.95, 3u );
      return c.y - c.x;
    }
    float relief( vec2 p ) {
      return 0.00028 * smoothstep( 0.0, 0.55, edge( p ) ) + 0.00012 * noise( p / SIZE * 90.0, ivec2( 90 ), 9u );
    }
    vec2 tone( vec2 p ) {
      return vec2( mix( 0.86, 1.0, smoothstep( 0.0, 0.3, edge( p ) ) ), 0.5 );
    }`,
};

/** Expanded polystyrene: beads of 3 to 4 mm, pressed together until their sides are flat. */
export const BEADS_SIZE = 0.064;
export const BEADS: Recipe = {
  width: 512,
  size: [BEADS_SIZE, BEADS_SIZE],
  glsl: /* glsl */ `
    vec3 bead( vec2 p ) {
      vec2 wobble = vec2( noise( p / SIZE * 34.0, ivec2( 34 ), 1u ), noise( p / SIZE * 34.0, ivec2( 34 ), 2u ) );
      return cells( p / SIZE * 21.0 + wobble * 0.16, ivec2( 21 ), 0.72, 7u );
    }
    float relief( vec2 p ) {
      vec3 b = bead( p );
      float e = b.y - b.x;
      return 0.00012 * smoothstep( 0.0, 0.5, e ) + 0.00005 * b.z * smoothstep( 0.0, 0.2, e )
        + 0.00005 * noise( p / SIZE * 120.0, ivec2( 120 ), 4u );
    }
    vec2 tone( vec2 p ) {
      vec3 b = bead( p );
      float e = b.y - b.x;
      return vec2( mix( 0.93, 1.0, smoothstep( 0.0, 0.2, e ) ) * ( 0.965 + 0.035 * b.z ), 0.5 );
    }`,
};

/** Woven cotton gaffer tape. */
export const CLOTH_SIZE = 0.016;
export const CLOTH: Recipe = {
  width: 256,
  size: [CLOTH_SIZE, CLOTH_SIZE],
  glsl: /* glsl */ `
    float weave( vec2 p ) {
      vec2 q = p / SIZE * 26.0;
      vec2 cell = floor( q );
      vec2 s = abs( sin( q * 3.14159265 ) );
      float over = mod( cell.x + cell.y, 2.0 );
      return mix( s.y * ( 0.65 + 0.35 * s.x ), s.x * ( 0.65 + 0.35 * s.y ), over );
    }
    float relief( vec2 p ) {
      return 0.00009 * weave( p ) + 0.0006 * clouds( p / SIZE * 2.0, ivec2( 2 ), 6u );
    }
    vec2 tone( vec2 p ) { return vec2( 0.86 + 0.14 * weave( p ), 0.5 ); }`,
};

/** Raised anti-slip bars of the cable ramp: three along, three across, like a chequerboard. */
export const TREAD_SIZE = 0.084;
export const TREAD: Recipe = {
  width: 512,
  size: [TREAD_SIZE, TREAD_SIZE],
  glsl: /* glsl */ `
    float bars( vec2 p ) {
      float half_ = SIZE.x * 0.5;
      vec2 cell = floor( p / half_ );
      vec2 q = p - ( cell + 0.5 ) * half_;
      if ( mod( cell.x + cell.y, 2.0 ) > 0.5 ) q = q.yx;
      float d = 1.0;
      for ( int i = -1; i <= 1; i ++ ) {
        float y = float( i ) * 0.0082;
        d = min( d, segment( q, vec2( -0.0115, y ), vec2( 0.0115, y ) ) );
      }
      return d;
    }
    float relief( vec2 p ) {
      return 0.0013 * ( 1.0 - smoothstep( 0.0007, 0.0024, bars( p ) ) )
        + 0.00022 * noise( p / SIZE * 70.0, ivec2( 70 ), 8u );
    }
    vec2 tone( vec2 p ) {
      float top = 1.0 - smoothstep( 0.0005, 0.0018, bars( p ) );
      return vec2( 0.8 + 0.2 * top + 0.06 * ( clouds( p / SIZE * 3.0, ivec2( 3 ), 2u ) - 0.5 ), 0.5 - 0.09 * top );
    }`,
};

/** Sports parquet: strips of light beech laid in rows. */
export const PARQUET_SIZE: readonly [number, number] = [2.4, 2.24];
export const PARQUET: Recipe = {
  width: 1024,
  size: PARQUET_SIZE,
  glsl: /* glsl */ `
    const float ROW = 0.07;
    const float PLANK = 0.48;
    vec4 plank( vec2 p ) {
      float row = floor( p.y / ROW );
      float x = p.x / PLANK + random2( ivec2( 0, int( row ) ), ivec2( 1, 32 ), 3u ).x;
      float column = floor( x );
      vec2 r = random2( ivec2( int( column ), int( row ) ), ivec2( 5, 32 ), 4u );
      float dx = min( fract( x ), 1.0 - fract( x ) ) * PLANK;
      float dy = min( fract( p.y / ROW ), 1.0 - fract( p.y / ROW ) ) * ROW;
      return vec4( min( dx, dy ), r, row );
    }
    float relief( vec2 p ) { return - 0.0006 * ( 1.0 - smoothstep( 0.0, 0.004, plank( p ).x ) ); }
    vec2 tone( vec2 p ) {
      vec4 k = plank( p );
      float grain = noise( vec2( p.x / SIZE.x * 24.0 + k.y * 7.0, p.y / SIZE.y * 512.0 ), ivec2( 24, 512 ), 6u );
      float shade = 0.80 + 0.13 * k.y + 0.05 * ( grain - 0.5 ) + 0.05 * clouds( p / SIZE * 6.0, ivec2( 6 ), 9u );
      return vec2( shade * mix( 0.72, 1.0, smoothstep( 0.0, 0.003, k.x ) ), 0.46 + 0.08 * k.z );
    }`,
};

/** How much of the hall's light reaches each point of the floor next to walls, bins and bumper. */
export const FLOOR_SHADE_SIZE = 7.2;
const bin = (axis: 'topLength' | 'topWidth'): string => f(CONTAINER[axis] / 2 - 0.018);
export const FLOOR_SHADE: Recipe = {
  width: 1024,
  size: [FLOOR_SHADE_SIZE, FLOOR_SHADE_SIZE],
  once: true,
  glsl: /* glsl */ `${BEAM}
    const float SPREAD = 0.10;
    const float EDGE = ${f(FIELD_SIZE / 2 + WALL_THICKNESS / 2)};
    float outside( vec2 p, vec2 middle, vec2 half_ ) {
      return length( max( abs( p - middle ) - half_, 0.0 ) );
    }
    /** Share of the sky hidden by a long wall of height h at distance d. */
    float hidden( float d, float h ) { return 0.5 * ( 1.0 - d / sqrt( d * d + h * h ) ); }
    float relief( vec2 p ) { return 0.0; }

    /** Share of a light of half width soft that a bar of half width bar hides, seen d off its middle. */
    float covered( float d, float bar, float soft ) {
      return max( 0.0, min( d + soft, bar ) - max( d - soft, - bar ) ) / ( 2.0 * soft );
    }
    /** Direct sun behind the rails and posts of the wall. The higher a bar, the softer its shadow. */
    float sun( vec2 p ) {
      const vec2 TILT = vec2( ${f(SUN[0] / SUN[1])}, ${f(SUN[2] / SUN[1])} );
      float dark = 0.0;
      for ( int i = 0; i < 4; i ++ ) {
        // Turn so that this wall runs along x at y = + EDGE.
        vec2 q = i == 0 ? p : i == 1 ? vec2( p.y, - p.x ) : i == 2 ? - p : vec2( - p.y, p.x );
        vec2 t = i == 0 ? TILT : i == 1 ? vec2( TILT.y, - TILT.x ) : i == 2 ? - TILT : vec2( - TILT.y, TILT.x );
        for ( int k = 0; k < 2; k ++ ) {
          float h = k == 0 ? ${f(WALL_HEIGHT - 0.013)} : 0.004;
          vec2 hit = q + t * h;
          float soft = 0.004 + h * SPREAD;
          float inside_ = smoothstep( soft, - soft, abs( hit.x ) - EDGE - 0.015 );
          dark = max( dark, inside_ * covered( hit.y - EDGE, 0.0148 + 0.0127 * abs( t.y ), soft ) );
        }
        // Posts: height at which the ray to the light meets the wall.
        float rise = ( EDGE - q.y ) / t.y;
        if ( rise > 0.0 && rise < ${f(WALL_HEIGHT)} ) {
          float x = q.x + t.x * rise;
          float post = ${f(FIELD_SIZE / 6 + WALL_THICKNESS / 3)};
          float soft = 0.003 + rise * SPREAD;
          dark = max( dark, max( covered( abs( x ) - post, 0.018, soft ), covered( abs( x ) - EDGE, 0.022, soft ) ) );
        }
      }
      return 1.0 - dark;
    }
    vec2 tone( vec2 corner ) {
      vec2 p = corner - SIZE * 0.5;
      float wall = abs( max( abs( p.x ), abs( p.y ) ) - EDGE );
      bool beyond = max( abs( p.x ), abs( p.y ) ) > EDGE + 0.5;
      float dark = beyond ? 0.0 : hidden( max( wall - 0.015, 0.0 ), 0.035 ) * 1.5;
      dark += hidden( max( abs( wall ) - 0.015, 0.0 ), 0.31 ) * 0.22;
      bool inside_ = max( abs( p.x ), abs( p.y ) ) < EDGE;
      if ( inside_ ) {
        dark += hidden( max( abs( p.y - ${f(BUMPER.centerZ)} ) - ${f(BUMPER.width / 2)}, 0.0 ), 0.042 ) * 1.5;
        ${CONTAINER_SPOTS.map(
          ({ position: [x, , z] }) => `{
          float d = outside( p, vec2( ${f(x)}, ${f(z)} ), vec2( ${bin('topLength')}, ${bin('topWidth')} ) );
          dark += hidden( d, 0.11 ) * 1.5 / ( 1.0 + d * d / 0.02 );
        }`,
        ).join('\n')}
      }
      // The daylight fades towards the walls of the hall, so the field stays the brightest place.
      float away = mix( 1.0, 0.72, smoothstep( 1.95, 3.5, length( p ) ) );
      // The mat takes only a little of the beam, so that the colours on it stay easy to read.
      float light = inside_ ? mix( ${f(1 / FLOOR_SUN)}, 1.0, beam( p ) ) : ${f(1 / FLOOR_SUN)};
      return vec2( mix( 1.0, clamp( 1.0 - dark, 0.12, 1.0 ), 0.8 ) * away, sun( p ) * light * away );
    }`,
};
