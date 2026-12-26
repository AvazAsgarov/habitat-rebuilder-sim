/**
 * The light of the scoreboard: the clock on top, and the score of blue and of red below it. Each
 * digit is seven strokes that the shader draws by itself, so a new second costs nothing but a few
 * numbers, and no edge is ever blurred.
 */
import { Color, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import type { SessionStatus } from '../../../modes/types';
import type { Team } from '../../../spec/field';
import { BOARD } from './furniture';

/** Strokes of a digit: top, upper right, lower right, bottom, lower left, upper left, middle. */
const DIGITS = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f] as const;
const MINUS = 0x40;
const DARK = 0;
/** Places for the digits of a score, with its sign, and of the clock. */
const PLACES = 5;
const CLOCK = 3;
/** The numbers in the shader are for a sheet of this height. It is drawn as large as the board is. */
const SHEET = 1.2;
/** Below this height are the scores, above it is the clock. */
const LINE = 0.02;

const strokesOf = (text: string): number[] =>
  [...text].map((sign) => (sign === '-' ? MINUS : (DIGITS[Number(sign)] ?? DARK)));

/** A number at the right end of its places. What is too long keeps its last digits. */
export const numberOn = (value: number): readonly number[] =>
  strokesOf(String(Math.round(value))).length > PLACES
    ? strokesOf('9'.repeat(PLACES))
    : [...Array<number>(PLACES).fill(DARK), ...strokesOf(String(Math.round(value)))].slice(-PLACES);

/** Minutes and seconds like on the match display. Without a clock only the middle strokes shine. */
export function clockOn(remaining: number | null): readonly number[] {
  if (remaining === null) return Array<number>(CLOCK).fill(MINUS);
  const seconds = Math.max(0, Math.ceil(remaining));
  const [minutes, rest] = [Math.floor(seconds / 60) % 10, seconds % 60];
  return strokesOf(`${minutes}${String(rest).padStart(2, '0')}`);
}

/** All strokes of the board: blue, clock, red. */
export function strokesFor({ scores, remaining }: Pick<SessionStatus, 'scores' | 'remaining'>) {
  const scoreOf = (team: Team): readonly number[] => {
    const score = scores[team];
    return score ? numberOn(score.total) : Array<number>(PLACES).fill(DARK);
  };
  return [...scoreOf('blue'), ...clockOn(remaining), ...scoreOf('red')];
}

const OFF = strokesFor({ scores: {}, remaining: null }).map(() => DARK);

export class Scoreboard {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly strokes = { value: OFF };

  constructor() {
    const { width, height } = BOARD;
    const scale = SHEET / height;
    const paint = (hex: number): { value: Color } => ({ value: new Color(hex) });
    const material = new ShaderMaterial({
      uniforms: {
        strokes: this.strokes,
        // Calmer than the pieces and the containers, like everything in the hall.
        blue: paint(0x34496d),
        red: paint(0x6e3b40),
        ground: paint(0x282e36),
        light: paint(0xf3f1e6),
      },
      defines: { SIGNS: OFF.length },
      vertexShader: /* glsl */ `
        varying vec2 vAt;
        void main() {
          vAt = position.xy * ${scale.toFixed(4)};
          gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }`,
      fragmentShader: /* glsl */ `
        uniform int strokes[ SIGNS ];
        uniform vec3 blue;
        uniform vec3 red;
        uniform vec3 ground;
        uniform vec3 light;
        varying vec2 vAt;

        float stroke( vec2 p, vec2 a, vec2 b ) {
          vec2 way = b - a;
          return length( p - a - way * clamp( dot( p - a, way ) / dot( way, way ), 0.0, 1.0 ) );
        }
        /** How much of this point shines. Strokes that are off can still be seen a little. */
        float digit( vec2 p, vec2 size, int lit, float blur ) {
          p.x -= p.y * 0.12;
          vec2 h = size * 0.5;
          float thick = size.x * 0.11;
          vec2 corner = vec2( h.x, h.y ) - thick;
          float gap = thick * 0.55;
          float shine = 0.0;
          for ( int i = 0; i < 7; i ++ ) {
            vec2 a, b;
            if ( i == 0 ) { a = vec2( - corner.x + gap, corner.y ); b = vec2( corner.x - gap, corner.y ); }
            else if ( i == 1 ) { a = vec2( corner.x, corner.y - gap ); b = vec2( corner.x, gap ); }
            else if ( i == 2 ) { a = vec2( corner.x, - gap ); b = vec2( corner.x, - corner.y + gap ); }
            else if ( i == 3 ) { a = vec2( - corner.x + gap, - corner.y ); b = vec2( corner.x - gap, - corner.y ); }
            else if ( i == 4 ) { a = vec2( - corner.x, - gap ); b = vec2( - corner.x, - corner.y + gap ); }
            else if ( i == 5 ) { a = vec2( - corner.x, corner.y - gap ); b = vec2( - corner.x, gap ); }
            else { a = vec2( - corner.x + gap, 0.0 ); b = vec2( corner.x - gap, 0.0 ); }
            float power = ( ( lit >> i ) & 1 ) == 1 ? 1.0 : 0.045;
            shine = max( shine, power * ( 1.0 - smoothstep( thick - blur, thick + blur, stroke( p, a, b ) ) ) );
          }
          return shine;
        }
        /** A row of digits round a middle. */
        float row( vec2 p, vec2 size, float step_, int first, int count, float blur ) {
          float place = p.x / step_ + float( count ) * 0.5;
          int k = int( floor( place ) );
          if ( k < 0 || k >= count ) return 0.0;
          vec2 q = vec2( ( place - float( k ) - 0.5 ) * step_, p.y );
          return digit( q, size, strokes[ first + k ], blur );
        }
        void main() {
          vec2 half_ = vec2( ${((width / 2) * scale).toFixed(3)}, ${(SHEET / 2).toFixed(3)} );
          float blur = max( 0.7 * fwidth( vAt.y ), 0.001 );
          float middle = ${LINE.toFixed(3)};
          vec3 color = ground;
          float shine = 0.0;
          if ( vAt.y > middle ) {
            vec2 p = vAt - vec2( 0.0, ( half_.y + middle ) * 0.5 );
            float right = p.x - 0.08;
            shine = row( vec2( right - 0.13, p.y ), vec2( 0.2, 0.4 ), 0.27, ${PLACES + 1}, 2, blur );
            shine = max( shine, row( vec2( right + 0.35, p.y ), vec2( 0.2, 0.4 ), 0.27, ${PLACES}, 1, blur ) );
            vec2 dot_ = vec2( right + 0.175, abs( p.y ) - 0.085 );
            shine = max( shine, 1.0 - smoothstep( 0.024 - blur, 0.024 + blur, length( dot_ ) ) );
          } else {
            vec2 p = vec2( abs( vAt.x ) - half_.x * 0.5, vAt.y - ( middle - half_.y ) * 0.5 );
            bool isRed = vAt.x > 0.0;
            // A rim of dark ground round both fields.
            vec2 room = vec2( half_.x * 0.5, ( middle + half_.y ) * 0.5 ) - 0.025 - abs( p );
            float field = smoothstep( - blur, blur, min( room.x, room.y ) );
            color = mix( ground, isRed ? red : blue, field );
            p.x = vAt.x - ( isRed ? 0.5 : - 0.5 ) * half_.x;
            shine = row( p, vec2( 0.145, 0.3 ), 0.195, isRed ? ${PLACES + CLOCK} : 0, ${PLACES}, blur );
          }
          gl_FragColor = vec4( mix( color, light, shine ), 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new Mesh(new PlaneGeometry(width, height), material);
  }

  show(status: Pick<SessionStatus, 'scores' | 'remaining'> | null): void {
    this.strokes.value = status ? strokesFor(status) : OFF;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
