/** What a drill needs on the field: lines with their words, goals, and rules for the free room. */
import {
  AlwaysDepth,
  CustomBlending,
  Group,
  Mesh,
  MeshBasicMaterial,
  type Material,
  type PerspectiveCamera,
  type Texture,
} from 'three';
import type { Mark } from '../../modes/drill';
import { containerAt } from '../../rules/zones';
import { clamp, type Vec2 } from '../../shared/math';
import type { FloorRect } from '../../spec/field';
import {
  cornersOf,
  directionsFor,
  heightUnder,
  isLarge,
  readableFrom,
  tapeOf,
  wordOf,
  type LineMark,
} from './paint';
import { Print, printMesh } from './print';
import { Rulers, type RoomMark } from './rulers';
import { Stencil } from './stencil';

type GoalMark = Extract<Mark, { kind: 'goal' }>;
export type StakeMark = Extract<Mark, { kind: 'stake' }>;

/** Seconds in which a mark comes or goes, and in which a word turns to the reader. */
const FADE = { mark: 0.25, room: 0.12, word: 0.16 } as const;
/** Lines and goals on the field at the same time, also while one replaces another. */
const PATCHES = { lines: 160, goals: 32 } as const;

/** Something that comes and goes softly. */
interface Shown<M> {
  mark: M;
  strength: number;
  isWanted: boolean;
}

interface ShownLine extends Shown<LineMark> {
  /** The way in which its word lies, and how much of it can be seen. */
  way: number | null;
  word: number;
}

export class Marks {
  readonly group = new Group();
  private readonly stencil = new Stencil();
  private readonly lines = new Print(PATCHES.lines, this.stencil);
  private readonly goals = new Print(PATCHES.goals, this.stencil);
  private readonly rulers = new Rulers();
  private readonly meshes: readonly Mesh[];
  private marks: readonly Mark[] = [];
  private shownLines: ShownLine[] = [];
  private shownGoals: Shown<GoalMark>[] = [];
  /** The rules that are on the field, or that are just leaving it. */
  private lastRooms: readonly RoomMark[] = [];
  private roomStrength = 0;
  /** Pictures in which all of it is drawn unseen, so that the start of a drill costs nothing. */
  private rehearsal = 2;

  constructor(floorShade: Texture) {
    // Shows through the wall of a container, but never through a piece or a robot: it is drawn after
    // the containers and before them.
    const faint = new Mesh(
      this.goals.geometry,
      new MeshBasicMaterial({
        vertexColors: true,
        alphaMap: this.stencil.texture,
        opacity: 0.65,
        depthFunc: AlwaysDepth,
        depthWrite: false,
        blending: CustomBlending,
      }),
    );
    faint.frustumCulled = false;
    faint.renderOrder = -1;
    this.meshes = [
      faint,
      printMesh(this.lines, this.stencil, floorShade),
      printMesh(this.goals, this.stencil, floorShade),
    ];
    this.group.add(...this.meshes, ...this.rulers.meshes);
  }

  /** Takes everything away at once. */
  clear(): void {
    this.marks = [];
    this.shownLines = [];
    this.shownGoals = [];
    this.lastRooms = [];
    this.roomStrength = 0;
  }

  resize(width: number, height: number): void {
    this.rulers.resize(width, height);
  }

  /** What is at stake, for the signs over the field. */
  get stakes(): readonly StakeMark[] {
    return this.marks.filter((mark) => mark.kind === 'stake');
  }

  /** The rules that are on the field now, for their numbers. */
  get rooms(): readonly RoomMark[] {
    return this.roomStrength > 0.5 ? this.lastRooms : [];
  }

  update(marks: readonly Mark[], camera: PerspectiveCamera, seconds: number): void {
    if (marks !== this.marks) this.take(marks);
    const e = camera.matrixWorld.elements;
    this.lines.begin();
    this.goals.begin();
    this.drawLines([e[0]!, e[2]!], seconds);
    this.drawGoals(seconds);
    this.lines.end();
    this.goals.end();
    const isMeasuring = this.marks.some(({ kind }) => kind === 'room');
    this.roomStrength = towards(this.roomStrength, isMeasuring, seconds / FADE.room);
    this.rulers.place(this.lastRooms, this.roomStrength);
    if (this.rehearsal > 0) this.rehearse();
  }

  dispose(): void {
    for (const { geometry, material } of this.meshes) {
      geometry.dispose();
      (material as Material).dispose();
    }
    this.rulers.dispose();
    this.stencil.texture.dispose();
  }

  private rehearse(): void {
    this.rehearsal--;
    for (const print of [this.lines, this.goals]) {
      print.begin();
      print.add({ middle: [0, 0], right: [1, 0], up: [0, -1], look: 'white' }, 0, 0);
      print.end();
    }
    const nothing: RoomMark = { kind: 'room', from: [0, 0, 0], to: [1, 0, 0], mm: 0, tight: false };
    this.rulers.place([nothing], 1e-6);
  }

  private take(marks: readonly Mark[]): void {
    this.marks = marks;
    const rooms = marks.filter((mark) => mark.kind === 'room');
    // The last ones stay until they have faded.
    if (rooms.length > 0) this.lastRooms = rooms;
    this.shownLines = merge(
      this.shownLines,
      marks.filter((mark) => mark.kind === 'line'),
      sameLine,
      (shown) => ({ ...shown, way: null, word: 1 }),
    );
    this.shownGoals = merge(
      this.shownGoals,
      marks.filter((mark) => mark.kind === 'goal'),
      sameGoal,
      (shown) => shown,
    );
  }

  private drawLines(right: Vec2, seconds: number): void {
    this.shownLines = fade(this.shownLines, seconds);
    for (const line of this.shownLines) {
      const { mark, strength } = line;
      for (const patch of tapeOf(mark)) this.lines.add(patch, 0, strength);
      const ways = directionsFor(mark);
      const wanted = readableFrom(right, ways, line.way);
      line.word = towards(line.word, line.way === wanted, seconds / FADE.word);
      if (line.way === null || line.word === 0) line.way = wanted;
      const word = wordOf(mark, ways[line.way]!, this.stencil.width(mark.label));
      this.lines.add(word, 0, strength * line.word);
    }
  }

  private drawGoals(seconds: number): void {
    this.shownGoals = fade(this.shownGoals, seconds);
    for (const { mark, strength } of this.shownGoals) {
      const height = heightUnder(containerAt(...middleOf(mark.area)) >= 0);
      // Tape around a large area runs under the containers and does not show through them.
      const print = isLarge(mark.area) ? this.lines : this.goals;
      for (const patch of cornersOf(mark.area)) print.add(patch, height, strength);
    }
  }
}

/** One step from 0 to 1 or back. */
const towards = (value: number, isOn: boolean, step: number): number =>
  clamp(value + (isOn ? step : -step), 0, 1);

/** Keeps what is still wanted, lets go of the rest, and begins with what is new. */
function merge<M, S extends Shown<M>>(
  shown: readonly S[],
  wanted: readonly M[],
  same: (a: M, b: M) => boolean,
  begin: (shown: Shown<M>) => S,
): S[] {
  for (const old of shown) {
    const now = wanted.find((mark) => same(mark, old.mark));
    old.isWanted = now !== undefined;
    old.mark = now ?? old.mark;
  }
  const fresh = wanted.filter((mark) => !shown.some((old) => same(mark, old.mark)));
  return [...shown, ...fresh.map((mark) => begin({ mark, strength: 0, isWanted: true }))];
}

function fade<S extends Shown<unknown>>(shown: readonly S[], seconds: number): S[] {
  for (const one of shown) {
    one.strength = towards(one.strength, one.isWanted, seconds / FADE.mark);
  }
  return shown.filter(({ strength, isWanted }) => strength > 0 || isWanted);
}

const sameLine = (a: LineMark, b: LineMark): boolean =>
  a.label === b.label && apart(a.from, b.from) < SAME_LINE && apart(a.to, b.to) < SAME_LINE;

/** A goal goes with the piece that it surrounds while somebody pushes it. */
const sameGoal = ({ area: a }: GoalMark, { area: b }: GoalMark): boolean =>
  apart(middleOf(a), middleOf(b)) < SAME_GOAL;

/** Metres. */
const SAME_LINE = 1e-3;
const SAME_GOAL = 0.03;

const apart = ([a, b]: Vec2, [c, d]: Vec2): number => Math.hypot(a - c, b - d);
const middleOf = ({ minX, maxX, minZ, maxZ }: FloorRect): Vec2 => [
  (minX + maxX) / 2,
  (minZ + maxZ) / 2,
];
