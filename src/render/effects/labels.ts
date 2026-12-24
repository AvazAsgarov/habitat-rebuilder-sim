/**
 * Flat signs on top of the picture: points, penalty cards and the mark over the opponent. They keep
 * their size on screen, so they are as sharp from the driver's place as next to the claw. All of
 * them together are one draw call, and none when there is nothing to show.
 */
import {
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
} from 'three';
import { CELL, Glyphs } from './glyphs';

export interface Sign {
  /** Middle of the text in CSS pixels from the upper left corner, and the height of its line. */
  readonly x: number;
  readonly y: number;
  readonly height: number;
  readonly strength: number;
  readonly fill: Color;
  readonly border: Color;
}

/** What one flat square shows. */
const BORDER = 0;
const FILL = 1;
const CARD = 2;
const MARK = 3;

const LETTER_SPACING = 0.03;
/** A tilted card looks as if somebody held it up. */
const CARD_TURN = 0.09;

export class Labels {
  readonly mesh: Mesh;
  private readonly glyphs = new Glyphs();
  private readonly size = { value: new Vector2(1, 1) };
  private readonly spot: InstancedBufferAttribute;
  private readonly look: InstancedBufferAttribute;
  private readonly tint: InstancedBufferAttribute;
  private readonly edge: InstancedBufferAttribute;
  private readonly geometry = new InstancedBufferGeometry();
  private used = 0;

  constructor(private readonly capacity: number) {
    const square = new PlaneGeometry(2, 2);
    this.geometry.index = square.index;
    this.geometry.setAttribute('position', square.getAttribute('position'));
    const attribute = (name: string, size: number): InstancedBufferAttribute => {
      const values = new InstancedBufferAttribute(new Float32Array(capacity * size), size);
      values.setUsage(DynamicDrawUsage);
      this.geometry.setAttribute(name, values);
      return values;
    };
    this.spot = attribute('spot', 4);
    this.look = attribute('look', 4);
    this.tint = attribute('tint', 3);
    this.edge = attribute('edge', 3);
    this.geometry.instanceCount = 0;
    const material = new ShaderMaterial({
      uniforms: { size: this.size, glyphs: { value: this.glyphs.texture } },
      defines: { SHARE: this.glyphs.share.toFixed(8), REACH: CELL.reach.toFixed(8) },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform vec2 size;
        attribute vec4 spot;
        attribute vec4 look;
        attribute vec3 tint;
        attribute vec3 edge;
        varying vec2 vAt;
        varying vec2 vHalf;
        varying vec3 vTint;
        varying vec3 vEdge;
        varying float vStrength;
        varying float vCell;
        flat varying int vForm;
        void main() {
          vForm = int( look.x + 0.5 );
          vCell = look.y;
          vStrength = look.z;
          vTint = tint;
          vEdge = edge;
          vHalf = spot.zw;
          vAt = position.xy * spot.zw;
          float c = cos( look.w );
          float s = sin( look.w );
          vec2 at = spot.xy + vec2( c * vAt.x + s * vAt.y, s * vAt.x - c * vAt.y );
          gl_Position = vec4( at.x / size.x * 2.0 - 1.0, 1.0 - at.y / size.y * 2.0, 0.0, 1.0 );
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D glyphs;
        varying vec2 vAt;
        varying vec2 vHalf;
        varying vec3 vTint;
        varying vec3 vEdge;
        varying float vStrength;
        varying float vCell;
        flat varying int vForm;
        const vec3 INK = vec3( 0.05, 0.065, 0.08 );
        /* Distance to a triangle that points down, in pixels, positive inside. */
        float triangle( vec2 p, float r ) {
          p.y = -p.y;
          p.x = abs( p.x );
          return r * 0.5 - max( p.x * 0.866 + p.y * 0.5, -p.y );
        }
        void main() {
          float pixel = fwidth( vAt.x ) + fwidth( vAt.y );
          pixel = max( 0.0001, pixel * 0.7 );
          vec3 color = vTint;
          float cover;
          if ( vForm < 2 ) {
            vec2 cell = vAt / vHalf * 0.5 + 0.5;
            float raw = texture2D( glyphs, vec2( vCell + cell.x * SHARE, 1.0 - cell.y ) ).r;
            // Height of the text in pixels, from the height of the cell.
            float height = vHalf.y * 2.0 / float( ${CELL.height} );
            float d = ( raw * 255.0 - 128.0 ) / 127.0 * REACH * height;
            if ( vForm == 1 ) {
              cover = smoothstep( -0.5, 0.5, d / pixel );
            } else {
              float wide = max( 1.6, height * 0.075 );
              float border = smoothstep( -0.5, 0.5, ( d + wide ) / pixel );
              float dark = smoothstep( -0.5, 0.5, ( d + wide + max( 1.0, height * 0.03 ) ) / pixel );
              color = mix( INK, vEdge, border );
              cover = max( border, dark * 0.7 );
            }
          } else if ( vForm == 2 ) {
            float corner = vHalf.y * 0.24;
            vec2 q = abs( vAt ) - vHalf + corner + 1.0;
            float d = corner - length( max( q, 0.0 ) ) - min( max( q.x, q.y ), 0.0 );
            float wide = max( 2.0, vHalf.y * 0.13 );
            color = mix( vEdge, vTint, smoothstep( -0.5, 0.5, ( d - wide ) / pixel ) );
            cover = smoothstep( -0.5, 0.5, d / pixel );
          } else {
            float d = triangle( vAt, vHalf.y );
            color = mix( vEdge, vTint, smoothstep( -0.5, 0.5, ( d - 2.0 ) / pixel ) );
            color = mix( INK, color, smoothstep( -0.5, 0.5, ( d - 0.6 ) / pixel ) );
            cover = smoothstep( -0.5, 0.5, d / pixel );
          }
          gl_FragColor = vec4( color, cover * vStrength );
          if ( gl_FragColor.a < 0.004 ) discard;
        }`,
    });
    this.mesh = new Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 40;
  }

  /** Width of a text of this height, without its border. */
  width(text: string, height: number): number {
    const letters = [...text].reduce((sum, c) => sum + this.glyphs.width(c), 0);
    return (letters + LETTER_SPACING * (text.length - 1)) * height;
  }

  begin(width: number, height: number): void {
    this.size.value.set(width, height);
    this.used = 0;
  }

  /** Points with a border in the colour of the team. */
  points(text: string, sign: Sign): void {
    // All borders first, so that none of them covers a neighbour.
    for (const form of [BORDER, FILL]) this.letters(text, sign, form, 0);
  }

  /** Points on a card, like the one a referee holds up. The border is the frame of the card. */
  card(text: string, sign: Sign, paper: Color): void {
    const { x, y, height, strength, border } = sign;
    const halfWidth = this.width(text, height) / 2 + height * 0.28;
    const spot = [x, y, halfWidth, height * 0.62] as const;
    this.put(spot, CARD, 0, strength, CARD_TURN, paper, border);
    this.letters(text, sign, FILL, CARD_TURN);
  }

  /** A triangle that points down at something. */
  mark({ x, y, height, strength, fill, border }: Sign): void {
    this.put([x, y, height, height], MARK, 0, strength, 0, fill, border);
  }

  end(): void {
    this.geometry.instanceCount = this.used;
    this.mesh.visible = this.used > 0;
    if (this.used === 0) return;
    for (const values of [this.spot, this.look, this.tint, this.edge]) values.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    (this.mesh.material as ShaderMaterial).dispose();
    this.glyphs.texture.dispose();
  }

  private letters(
    text: string,
    { x, y, height, strength, fill, border }: Sign,
    form: number,
    turn: number,
  ): void {
    let along = -this.width(text, height) / 2;
    for (const character of text) {
      const width = this.glyphs.width(character) * height;
      const middle = along + width / 2;
      const [dx, dy] = [middle * Math.cos(turn), middle * Math.sin(turn)];
      const spot = [x + dx, y + dy, (CELL.width / 2) * height, (CELL.height / 2) * height] as const;
      this.put(spot, form, this.glyphs.place(character), strength, turn, fill, border);
      along += width + LETTER_SPACING * height;
    }
  }

  private put(
    [x, y, halfWidth, halfHeight]: readonly [number, number, number, number],
    form: number,
    cell: number,
    strength: number,
    turn: number,
    fill: Color,
    border: Color,
  ): void {
    if (this.used === this.capacity) return;
    const i = this.used++;
    this.spot.setXYZW(i, x, y, halfWidth, halfHeight);
    this.look.setXYZW(i, form, cell, strength, turn);
    this.tint.setXYZ(i, fill.r, fill.g, fill.b);
    this.edge.setXYZ(i, border.r, border.g, border.b);
  }
}
