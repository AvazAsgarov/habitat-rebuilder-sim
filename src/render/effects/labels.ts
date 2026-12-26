/**
 * Flat signs on top of the picture. Each kind has a shape of its own, so that nobody needs the colours
 * to tell them apart: free numbers for what was won, a dark plate for a loss, a light one with a tick
 * when a loss is gone, and a card with a name for a penalty. They keep their size on screen, so they
 * are as sharp from the driver's place as next to the claw. All of them together are one draw call,
 * and none when there is nothing to show.
 */
import {
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearSRGBColorSpace,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  type Object3D,
} from 'three';
import type { Team } from '../../spec/field';
import { TEAM_COLOR } from '../shade/palette';
import { PLATE as COUNT } from './counting';
import { CELL, Glyphs, TICK, type Alphabet } from './glyphs';
import type { Size } from './layout';
import { signed, type EffectKind } from './plan';

export interface Sign {
  readonly kind: EffectKind;
  readonly text: string;
  /** Who pays, on a penalty card. */
  readonly word: string;
  readonly team: Team;
}

/** Middle of a sign in CSS pixels from the upper left corner, and the height of its line. */
export interface Stand {
  readonly x: number;
  readonly y: number;
  readonly height: number;
  readonly strength: number;
}

/** Where on the screen a sign belongs. */
export interface Target {
  readonly x: number;
  readonly y: number;
}

export interface SignPainter {
  readonly mesh: Object3D;
  /** Room that a sign takes at this height of its line. */
  extent(sign: Sign, height: number): Size;
  /** Starts a new picture with this size in CSS pixels. */
  begin(width: number, height: number): void;
  /** With `target`, a small pointer at the side of the sign shows which place it speaks of. */
  sign(sign: Sign, stand: Stand, target?: Target): void;
  /** A triangle that points down at a robot of this team. */
  mark(team: Team, stand: Stand): void;
  /** The number of a rule: white on red with too little room, and green on white with enough. */
  number(mm: string, stand: Stand, isTight: boolean, target?: Target): void;
  numberExtent(mm: string, height: number): Size;
  /** What a place costs now, or what one more piece would earn there. */
  stake(points: number, stand: Stand): void;
  stakeExtent(points: number, height: number): Size;
  /** One of several things that are counted. The last one is what is too much. */
  count(text: string, stand: Stand, isLast: boolean, target?: Target): void;
  end(): void;
  dispose(): void;
}

/** Colours that are shown as they are, without the light of the hall. */
const shown = (hex: number): Color => new Color().setHex(hex, LinearSRGBColorSpace);
const WHITE = shown(0xffffff);
const INK = shown(0x15191c);
const LEAF = shown(0xdcff9e);
const PAPER = shown(0xf4f7f7);
const PENCIL = shown(0x56616a);
const GREEN = shown(0x14853f);
const RED = shown(0xc4201c);
const YELLOW = shown(0xffc400);
const TEAM: Record<Team, Color> = { blue: shown(TEAM_COLOR.blue), red: shown(TEAM_COLOR.red) };

/** What one flat square shows. */
const BORDER = 0;
const FILL = 1;
const PLATE = 2;
const MARK = 3;

/** Squares for the longest card: a pointer, two plates, a word and a number. */
const SQUARES = 11;
/** Six rules with a line, a plate, three digits and the unit. */
const NUMBERS = 6 * 7;
/** Ten places with a plate and up to four signs each. */
const STAKES = 10 * 5;
const LETTER_SPACING = 0.03;
/** A tilted card looks as if somebody held it up. */
const CARD_TURN = 0.09;
/** Sizes in heights of the text: air at the sides of a plate, its half height, a word on a card. */
const AIR = 0.24;
const PLATE_HALF = 0.52;
const CARD_HALF = 0.6;
const WORD = 0.66;
/** The unit of a rule is smaller than its number and stands on the same line. */
const UNIT = { size: 0.62, down: 0.13, gap: 0.08 } as const;
/** Half the width of the line from a number to its rule, in CSS pixels. */
const LEADER = 1.1;
/** Half length of the pointer. It is slim: a triangle with equal sides points in three directions. */
const POINTER = 0.26;
/** The coloured rim of a card. */
const RIM = 0.09;

/** All labels share one texture. */
let usual: Glyphs | null = null;

export class Labels implements SignPainter {
  readonly mesh: Mesh;
  private readonly size = { value: new Vector2(1, 1) };
  private readonly spot: InstancedBufferAttribute;
  private readonly look: InstancedBufferAttribute;
  private readonly tint: InstancedBufferAttribute;
  private readonly edge: InstancedBufferAttribute;
  private readonly geometry = new InstancedBufferGeometry();
  private readonly capacity: number;
  private used = 0;

  /** Room for this many signs, one mark, the numbers of the rules of a drill, and what is at stake. */
  constructor(
    signs: number,
    private readonly glyphs: Alphabet = (usual ??= new Glyphs()),
  ) {
    this.capacity = signs * SQUARES + 1 + NUMBERS + STAKES;
    const { capacity } = this;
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
              // Farther out the texture knows no distances: a wider border would fill the square.
              float most = REACH * height - pixel * 0.5;
              float wide = min( max( 1.6, height * 0.075 ), most );
              float rim = min( wide + max( 1.0, height * 0.03 ), most );
              float border = smoothstep( -0.5, 0.5, ( d + wide ) / pixel );
              float dark = smoothstep( -0.5, 0.5, ( d + rim ) / pixel );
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
            float d = triangle( vec2( vAt.x * vHalf.y / vHalf.x, vAt.y ), vHalf.y );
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

  extent(sign: Sign, height: number): Size {
    const text = this.width(sign.text, height) / 2;
    if (sign.kind === 'gain' || sign.kind === 'tree') {
      return { halfWidth: text + 0.1 * height, halfHeight: 0.45 * height };
    }
    if (sign.kind === 'penalty') {
      const halfWidth = text + this.wordRoom(sign.word, height) / 2 + (AIR + RIM / 2) * height;
      const tilt = halfWidth * Math.sin(CARD_TURN);
      return { halfWidth, halfHeight: CARD_HALF * height + tilt };
    }
    const tick = sign.kind === 'undone' ? this.width(TICK, height) / 2 : 0;
    return { halfWidth: text + tick + AIR * height, halfHeight: PLATE_HALF * height };
  }

  begin(width: number, height: number): void {
    this.size.value.set(width, height);
    this.used = 0;
  }

  sign(sign: Sign, stand: Stand, target?: Target): void {
    const { kind, text, team } = sign;
    if (target) this.pointer(sign, stand, target);
    if (kind === 'penalty') return this.card(sign, stand);
    if (kind === 'loss') {
      this.plate(this.extent(sign, stand.height), stand, INK, TEAM[team]);
      return this.letters(text, stand, WHITE);
    }
    if (kind === 'undone') return this.undone(sign, stand);
    // All borders first, so that none of them covers a neighbour.
    this.letters(text, stand, TEAM[team], { form: BORDER });
    this.letters(text, stand, kind === 'tree' ? LEAF : WHITE);
  }

  mark(team: Team, { x, y, height, strength }: Stand): void {
    this.put([x, y, height, height], MARK, 0, strength, 0, TEAM[team], WHITE);
  }

  numberExtent(mm: string, height: number): Size {
    const text = this.width(mm, height) + this.unitRoom(height);
    return { halfWidth: text / 2 + 0.32 * height, halfHeight: 0.68 * height };
  }

  number(mm: string, stand: Stand, isTight: boolean, target?: Target): void {
    const { y, height } = stand;
    const [paper, ink] = isTight ? [RED, WHITE] : [PAPER, GREEN];
    const size = this.numberExtent(mm, height);
    if (target) this.leader(stand, target);
    this.plate(size, stand, paper, ink);
    const unit = this.unitRoom(height);
    this.letters(mm, stand, ink, { along: -unit / 2 });
    const small = { ...stand, y: y + UNIT.down * height, height: UNIT.size * height };
    const along = (this.width(mm, height) + UNIT.gap * height) / 2;
    this.letters('mm', small, ink, { along });
  }

  stakeExtent(points: number, height: number): Size {
    return {
      halfWidth: this.width(signed(points), height) / 2 + AIR * height,
      halfHeight: PLATE_HALF * height,
    };
  }

  /** A loss looks as when it happens. A gain is not won yet, so it stands on paper. */
  stake(points: number, stand: Stand): void {
    const [paper, ink] = points < 0 ? [RED, WHITE] : [PAPER, GREEN];
    this.plate(this.stakeExtent(points, stand.height), stand, paper, ink);
    this.letters(signed(points), stand, ink);
  }

  count(text: string, stand: Stand, isLast: boolean, target?: Target): void {
    if (target) this.leader(stand, target);
    const half = COUNT * stand.height;
    const [paper, ink] = isLast ? [YELLOW, INK] : [INK, WHITE];
    this.plate({ halfWidth: half, halfHeight: half }, stand, paper, isLast ? INK : WHITE);
    this.letters(text, stand, ink);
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

  private pointer(sign: Sign, { x, y, height, strength }: Stand, target: Target): void {
    const size = POINTER * height;
    const side = target.x < x ? -1 : 1;
    const edge = x + side * (this.extent(sign, height).halfWidth + size * 0.5);
    // The triangle points down, so this turns it to the target.
    const turn = Math.atan2(edge - target.x, target.y - y);
    this.put(
      [edge, y, size * 0.55, size],
      MARK,
      0,
      strength,
      turn,
      TEAM[sign.team],
      TEAM[sign.team],
    );
  }

  /** A thin white line from the middle of a plate to its place. */
  private leader({ x, y, height, strength }: Stand, target: Target): void {
    const [dx, dy] = [target.x - x, target.y - y];
    const middle = { x: x + dx / 2, y: y + dy / 2, height, strength };
    const size = { halfWidth: Math.hypot(dx, dy) / 2, halfHeight: LEADER };
    this.plate(size, middle, WHITE, WHITE, { turn: Math.atan2(dy, dx) });
  }

  /** Struck through and ticked off. */
  private undone(sign: Sign, stand: Stand): void {
    const { height } = stand;
    this.plate(this.extent(sign, height), stand, PAPER, TEAM[sign.team]);
    const text = this.width(sign.text, height) / 2;
    const tick = this.width(TICK, height) / 2;
    this.letters(sign.text, stand, PENCIL, { along: -tick });
    const line = { halfWidth: text + 0.05 * height, halfHeight: Math.max(1.2, 0.05 * height) };
    this.plate(line, stand, GREEN, GREEN, { along: -tick, turn: -0.14 });
    this.letters(TICK, stand, GREEN, { along: text });
  }

  /** Who pays stands in words on the team's colour. */
  private card(sign: Sign, stand: Stand): void {
    const { height } = stand;
    const { halfWidth } = this.extent(sign, height);
    const halfHeight = CARD_HALF * height;
    const word = this.wordRoom(sign.word, height);
    const turn = CARD_TURN;
    this.plate({ halfWidth, halfHeight }, stand, TEAM[sign.team], TEAM[sign.team], { turn });
    const paper = {
      halfWidth: halfWidth - (word + RIM * height) / 2,
      halfHeight: halfHeight - RIM * height,
    };
    const along = halfWidth - paper.halfWidth - RIM * height;
    this.plate(paper, stand, YELLOW, YELLOW, { along, turn });
    this.letters(sign.text, stand, INK, { along, turn });
    const small = { ...stand, height: height * WORD };
    this.letters(sign.word, small, WHITE, { along: (word + RIM * height) / 2 - halfWidth, turn });
  }

  private unitRoom(height: number): number {
    return this.width('mm', UNIT.size * height) + UNIT.gap * height;
  }

  private wordRoom(word: string, height: number): number {
    return this.width(word, height * WORD) + AIR * height;
  }

  /** Width of a text of this height, without its border. */
  private width(text: string, height: number): number {
    const letters = [...text].reduce((sum, c) => sum + this.glyphs.width(c), 0);
    return (letters + LETTER_SPACING * (text.length - 1)) * height;
  }

  /** `along` moves the middle of the plate along the line of the text. */
  private plate(
    { halfWidth, halfHeight }: Size,
    { x, y, strength }: Stand,
    fill: Color,
    edge: Color,
    { along = 0, turn = 0 } = {},
  ): void {
    const spot = [x + along * Math.cos(turn), y + along * Math.sin(turn)] as const;
    this.put([...spot, halfWidth, halfHeight], PLATE, 0, strength, turn, fill, edge);
  }

  private letters(
    text: string,
    { x, y, height, strength }: Stand,
    color: Color,
    { along = 0, turn = 0, form = FILL } = {},
  ): void {
    let start = along - this.width(text, height) / 2;
    for (const character of text) {
      const width = this.glyphs.width(character) * height;
      const middle = start + width / 2;
      const [dx, dy] = [middle * Math.cos(turn), middle * Math.sin(turn)];
      const spot = [x + dx, y + dy, (CELL.width / 2) * height, (CELL.height / 2) * height] as const;
      this.put(spot, form, this.glyphs.place(character), strength, turn, color, color);
      start += width + LETTER_SPACING * height;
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
