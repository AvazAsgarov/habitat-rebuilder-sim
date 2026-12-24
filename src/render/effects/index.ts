/** Shows what happens on the field at the place where it happens. */
import { Color, Group, LinearSRGBColorSpace, Vector3, type PerspectiveCamera } from 'three';
import type { Moment } from '../../modes/types';
import { clamp, type Vec3 } from '../../shared/math';
import type { Team } from '../../spec/field';
import { TEAM_COLOR } from '../shade/palette';
import { Labels, type Sign } from './labels';
import { Leaves } from './leaves';
import { SIZE, stanceAt } from './motion';
import { effectOf, EffectQueue, MOST_SHOWN, type EffectKind, type Running } from './plan';

/** Height of the points as a share of the picture, and its limits in CSS pixels. */
const TEXT = { share: 0.056, least: 23, most: 58 } as const;
/** The opponent's effects are smaller and paler. */
const OTHER = { size: 0.74, strength: 0.88 } as const;
/** Metres between the place and the text beside it: room for the claw and the aim ring. */
const BESIDE = 0.085;
/** A border, a character and a card for the longest text, and one mark. */
const SQUARES = MOST_SHOWN * 9 + 1;
/** Metres above the floor of the mark over the opponent, and its half height in CSS pixels. */
const MARK = { up: 0.5, share: 0.017, least: 7, most: 18 } as const;
/** Closer than this the red robot fills the picture and needs no mark. */
const MARK_FROM = 1.1;
const MARK_CLEAR = 1.5;

/** Colours that are shown as they are, without the light of the hall. */
const shown = (hex: number): Color => new Color().setHex(hex, LinearSRGBColorSpace);
const WHITE = shown(0xffffff);
const INK = shown(0x15191c);
const CARD = shown(0xffc400);
const TEXT_COLOR: Record<EffectKind, Color> = {
  gain: WHITE,
  tree: shown(0xdcff9e),
  back: shown(0xe6eaec),
  loss: shown(0xccd3d8),
  penalty: INK,
};
const TEAM: Record<Team, Color> = { blue: shown(TEAM_COLOR.blue), red: shown(TEAM_COLOR.red) };
const DULL: Record<Team, Color> = { blue: shown(0x1a3157), red: shown(0x571c1e) };

/** A robot of the other team, and the place it stands at. */
export interface Opponent {
  readonly team: Team;
  readonly at: Vec3;
}

export class Effects {
  readonly group = new Group();
  private readonly queue = new EffectQueue();
  private readonly labels = new Labels(SQUARES);
  /** One for each team: both can finish a tree in the same second. */
  private readonly leaves: Record<Team, Leaves> = { blue: new Leaves(), red: new Leaves() };
  /** Which side of its place each text stands on, chosen when it begins. */
  private readonly sides: number[] = Array.from({ length: MOST_SHOWN }, () => 1);
  /** Pictures in which everything is drawn unseen, so that the first real effect costs nothing. */
  private rehearsal = 0;

  constructor(private readonly calm: () => boolean) {
    this.group.add(this.labels.mesh, this.leaves.blue.mesh, this.leaves.red.mesh);
  }

  /** Call with a new match. */
  reset(): void {
    this.queue.clear();
    this.rehearsal = 2;
  }

  show(moments: readonly Moment[], player: Team): void {
    this.queue.add(moments.flatMap((moment) => effectOf(moment, player) ?? []));
  }

  /** Sizes are in CSS pixels. */
  update(
    seconds: number,
    camera: PerspectiveCamera,
    width: number,
    height: number,
    opponents: readonly Opponent[],
  ): void {
    this.queue.update(seconds);
    const calm = this.calm();
    camera.updateMatrixWorld();
    this.labels.begin(width, height);
    this.leaves.blue.hide();
    this.leaves.red.hide();
    if (this.rehearsal > 0) this.rehearse();
    for (const opponent of opponents) this.mark(opponent, camera, width, height);
    for (const effect of this.queue.running) this.draw(effect, camera, width, height, calm);
    this.labels.end();
  }

  dispose(): void {
    this.labels.dispose();
    this.leaves.blue.dispose();
    this.leaves.red.dispose();
  }

  private draw(
    effect: Running,
    camera: PerspectiveCamera,
    width: number,
    height: number,
    calm: boolean,
  ): void {
    const { kind, team, own, text, at, age, slot, level } = effect;
    const { rise, scale, strength } = stanceAt(kind, age, calm);
    if (kind === 'tree') {
      const far = camera.position.distanceTo(place.set(...at));
      this.leaves[team].place(at, age, own, far, calm, strength);
    }
    if (!project(at, camera, width, height)) return;
    const middle = screen.x;
    if (age === 0) this.sides[slot] = middle > width / 2 ? -1 : 1;
    const side = this.sides[slot]!;
    right.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(BESIDE * side);
    if (!project([at[0] + right.x, at[1] + right.y, at[2] + right.z], camera, width, height))
      return;

    const line = clamp(height * TEXT.share, TEXT.least, TEXT.most) * (own ? 1 : OTHER.size);
    const size = line * SIZE[kind];
    const half = this.labels.width(text, size) / 2;
    const sign: Sign = {
      x: screen.x + side * (half + line * 0.55),
      y: screen.y - rise * line - level * line * 1.25,
      height: size * scale,
      strength: strength * (own ? 1 : OTHER.strength),
      fill: TEXT_COLOR[kind],
      border: kind === 'loss' ? DULL[team] : TEAM[team],
    };
    if (kind === 'penalty') this.labels.card(text, sign, CARD);
    else this.labels.points(text, sign);
  }

  private mark(
    { team, at: [x, , z] }: Opponent,
    camera: PerspectiveCamera,
    width: number,
    height: number,
  ): void {
    const at: Vec3 = [x, MARK.up, z];
    const far = camera.position.distanceTo(place.set(...at));
    const strength = clamp((far - MARK_FROM) / (MARK_CLEAR - MARK_FROM), 0, 1);
    if (strength === 0 || !project(at, camera, width, height)) return;
    const size = clamp(height * MARK.share, MARK.least, MARK.most);
    this.labels.mark({
      ...{ x: screen.x, y: screen.y - size, height: size, strength },
      ...{ fill: TEAM[team], border: WHITE },
    });
  }

  private rehearse(): void {
    this.rehearsal--;
    const unseen: Sign = { x: 0, y: 0, height: 1, strength: 0, fill: WHITE, border: WHITE };
    this.labels.points('+0', unseen);
    for (const leaves of Object.values(this.leaves)) leaves.place([0, -9, 0], 0, true, 1, true, 0);
  }
}

const place = new Vector3();
const right = new Vector3();
const screen = { x: 0, y: 0 };

/** Writes the CSS pixels of a place into `screen`. False when it is behind the camera. */
function project(at: Vec3, camera: PerspectiveCamera, width: number, height: number): boolean {
  place.set(...at).applyMatrix4(camera.matrixWorldInverse);
  if (place.z > -camera.near) return false;
  place.applyMatrix4(camera.projectionMatrix);
  screen.x = ((place.x + 1) / 2) * width;
  screen.y = ((1 - place.y) / 2) * height;
  return true;
}
