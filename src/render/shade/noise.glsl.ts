/** Repeating noise for the baked textures. `period` is the number of cells per repeat. */
export const NOISE = /* glsl */ `
uint mixBits( uint x ) {
  x ^= x >> 16u; x *= 0x7feb352du;
  x ^= x >> 15u; x *= 0x846ca68bu;
  return x ^ ( x >> 16u );
}
vec2 random2( ivec2 cell, ivec2 period, uint seed ) {
  cell = ( cell % period + period ) % period;
  uint a = mixBits( uint( cell.x ) + 1619u * mixBits( uint( cell.y ) + 31337u * ( seed + 1u ) ) );
  uint b = mixBits( a + 6971u );
  return vec2( a, b ) / 4294967295.0;
}
float noise( vec2 p, ivec2 period, uint seed ) {
  ivec2 i = ivec2( floor( p ) );
  vec2 f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  float a = random2( i, period, seed ).x;
  float b = random2( i + ivec2( 1, 0 ), period, seed ).x;
  float c = random2( i + ivec2( 0, 1 ), period, seed ).x;
  float d = random2( i + ivec2( 1, 1 ), period, seed ).x;
  return mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y );
}
float clouds( vec2 p, ivec2 period, uint seed ) {
  float sum = 0.0;
  float weight = 0.5;
  for ( int i = 0; i < 4; i ++ ) {
    sum += weight * noise( p, period, seed + uint( i ) );
    p *= 2.0;
    period *= 2;
    weight *= 0.5;
  }
  return sum / 0.9375;
}
/** Distance to the nearest and second nearest seed, in cells, and a random number of the nearest. */
vec3 cells( vec2 p, ivec2 period, float spread, uint seed ) {
  ivec2 i = ivec2( floor( p ) );
  vec2 f = fract( p );
  vec3 best = vec3( 9.0, 9.0, 0.0 );
  for ( int y = -2; y <= 2; y ++ ) {
    for ( int x = -2; x <= 2; x ++ ) {
      ivec2 cell = i + ivec2( x, y );
      vec2 r = random2( cell, period, seed );
      vec2 d = vec2( x, y ) + 0.5 + ( r - 0.5 ) * spread - f;
      float l = length( d );
      if ( l < best.x ) best = vec3( l, best.x, fract( r.x * 57.31 + r.y * 13.7 ) );
      else if ( l < best.y ) best.y = l;
    }
  }
  return best;
}
float segment( vec2 p, vec2 a, vec2 b ) {
  vec2 ab = b - a;
  return length( p - a - ab * clamp( dot( p - a, ab ) / dot( ab, ab ), 0.0, 1.0 ) );
}
`;
