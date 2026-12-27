/** Shows what happens on the field at the place where it happens. */
import { Group, type PerspectiveCamera } from 'three';
import type { Moment } from '../../modes/types';
import { clamp, type Vec3 } from '../../shared/math';
import type { Team } from '../../spec/field';
import { placeCounts } from './counting';
import type { Edges } from '../types';
import { Labels, type Sign, type SignPainter } from './labels';
import { chooseSide, inside, placeSign, type Box, type Side, type Size, type Wish } from './layout';
import { boxAround, placeNumbers, type NumberPlate } from '../marks/numbers';
import type { RoomMark } from '../marks/rulers';
import type { StakeMark } from '../marks';
import { Leaves } from './leaves';
import { stanceAt } from './motion';
import { effectOf, sizeOf, textOf } from './plan';
import { Screen } from './screen';
import { MOST_SHOWN, Stories, type Story } from './stories';

/** Height of the points as a share of the picture, and its limits in CSS pixels. */
const TEXT = { share: 0.044, least: 19, most: 46 } as const;
/** Height of the number of a rule, in the same way. */
const NUMBER = { share: 0.032, least: 14, most: 32 } as const;
/** What is at stake at a place, and the metres that it stands over it. */
const STAKE = { share: 0.034, least: 19, most: 34, over: 0.03 } as const;
/** Height of the numbers that count pieces in a replay. */
const COUNT = { share: 0.036, least: 15, most: 36 } as const;
/** The opponent's effects are smaller and paler. */
const OTHER = { size: 0.76, strength: 0.9 } as const;
/** Metres between the place and the text beside it: room for the claw and the aim ring. */
const BESIDE = 0.085;
/** Seconds for which a banner of the match display hangs under the boards. */
const BANNER = 3.3;
/** Two robots that stand no more pixels than this beside each other have no left and right. */
const BESIDE_EACH_OTHER = 8;
/** Metres above the floor of the mark over the opponent, and its half height in CSS pixels. */
const MARK = { up: 0.5, share: 0.017, least: 7, most: 18 } as const;
/** Closer than this the red robot fills the picture and needs no mark. */
const MARK_FROM = 1.1;
const MARK_CLEAR = 1.5;
/** Two robots that touch are at most so many metres apart, from middle to middle. */
const TOUCHING = 0.8;
/** After so many seconds without a picture, as in a hidden tab, everything on screen is old. */
const LONG = 1;
/** Another person has a colour. A robot without a person is a bot. */
const PERSON = { blue: 'BLUE', red: 'RED' } as const;
const BOT = { blue: 'BOT', red: 'BOT' } as const;
/** More trees than this are never finished in the same second. */
const TREES = 2;

/** A robot and the place it stands at. */
export interface Standing {
  readonly team: Team;
  readonly at: Vec3;
}

/** The rules of a drill, and what their numbers must not cover. */
export interface Measured {
  readonly rooms: readonly RoomMark[];
  readonly stakes: readonly StakeMark[];
  /** The corners of each such thing. */
  readonly keepClear: readonly (readonly Vec3[])[];
}

const NOTHING: Measured = { rooms: [], stakes: [], keepClear: [] };

/** A piece that gets a number. */
export interface Counted {
  readonly at: Vec3;
  /** Points on its edges, which show how much of the picture it takes. */
  readonly rims: readonly Vec3[];
}

/** What a text keeps while it is on screen: its side, and how far others have pushed it. */
interface Spot {
  readonly side: Side;
  readonly pushed: number;
}

export class Effects {
  readonly group = new Group();
  private readonly stories = new Stories();
  private readonly spots = new WeakMap<Story, Spot>();
  private readonly leaves = Array.from({ length: TREES }, () => new Leaves());
  private numbers: readonly NumberPlate[] = [];
  private player: Team = 'blue';
  /** What the cards call the other robot. */
  private others: Readonly<Record<Team, string>> = BOT;
  private paused = false;
  /** Seconds for which a banner still hangs under the boards. */
  private banner = 0;
  /** Pictures in which everything is drawn unseen, so that the first real effect costs nothing. */
  private rehearsal = 0;

  constructor(
    private readonly calm: () => boolean,
    private readonly painter: SignPainter = new Labels(MOST_SHOWN),
  ) {
    this.group.add(painter.mesh, ...this.leaves.map(({ mesh }) => mesh));
  }

  /** Call with a new match. `isDuel`: another person drives the other robot. */
  reset(player: Team, isDuel = false): void {
    this.player = player;
    this.others = isDuel ? PERSON : BOT;
    this.paused = false;
    this.forget();
    this.numbers = [];
    this.rehearsal = 2;
  }

  /** All news that is on screen, or waits for a place there, never happened. */
  forget(): void {
    this.banner = 0;
    this.stories.clear();
  }

  /** A match that stands still does not let its news run out. */
  pause(paused: boolean): void {
    this.paused = paused;
  }

  show(moments: readonly Moment[]): void {
    // Whoever scores and takes the lead must see both, the points and the banner.
    if (moments.some(({ kind }) => kind === 'lead' || kind === 'last-seconds')) {
      this.banner = BANNER;
    }
    this.stories.add(moments.flatMap((moment) => effectOf(moment, this.player) ?? []));
  }

  /** Until the next `update`: signs have their place in one picture only. */
  hideSigns(): void {
    this.painter.mesh.visible = false;
  }

  /** `seconds` since the last picture. Sizes are in CSS pixels. */
  update(
    seconds: number,
    camera: PerspectiveCamera,
    width: number,
    height: number,
    robots: readonly Standing[],
    measured: Measured = NOTHING,
  ): void {
    if (seconds > LONG) this.stories.clear();
    else if (!this.paused) this.stories.update(seconds);
    if (!this.paused) this.banner = Math.max(0, this.banner - seconds);
    const { painter } = this;
    camera.updateMatrixWorld();
    painter.begin(width, height);
    for (const leaves of this.leaves) leaves.hide();
    if (this.rehearsal > 0) this.rehearse();
    const screen = new Screen(camera, width, height, this.banner > 0);
    const taken: Box[] = [];
    for (const robot of robots) {
      if (robot.team !== this.player) taken.push(...this.mark(robot, screen));
    }
    const calm = this.calm();
    for (const story of this.stories.running) {
      taken.push(...this.draw(story, screen, robots, taken, calm));
    }
    this.drawStakes(measured.stakes, screen, taken);
    this.drawNumbers(measured, screen, taken);
    painter.end();
  }

  /**
   * In a replay, instead of `update`: only a number for each of these pieces. Where they are crowded
   * the numbers stand beside them, away from `robot`. Never under what `edges` says is covered.
   */
  count(
    pieces: readonly Counted[],
    robot: Vec3 | null,
    edges: Edges,
    camera: PerspectiveCamera,
    width: number,
    height: number,
    strength: number,
  ): void {
    const { painter } = this;
    camera.updateMatrixWorld();
    painter.begin(width, height);
    for (const leaves of this.leaves) leaves.hide();
    const screen = new Screen(camera, width, height, false);
    const tall = clamp(height * COUNT.share, COUNT.least, COUNT.most);
    const seen = pieces
      .map(({ at, rims }, i) => ({ i, at, ...boxAround(rims, screen) }))
      .filter(({ at }) => screen.find(at).isSeen);
    const middle = seen.reduce((sum, { x }) => sum + x, 0) / seen.length;
    const side = robot && screen.find(robot).x > middle ? -1 : 1;
    const { room, taken } = screen.without(edges);
    placeCounts(seen, tall, side, room, taken).forEach(({ x, y, target }, k) => {
      const { i } = seen[k]!;
      const stand = { x, y, height: tall, strength };
      painter.count(`${i + 1}`, stand, i === pieces.length - 1, target);
    });
    painter.end();
  }

  dispose(): void {
    this.painter.dispose();
    for (const leaves of this.leaves) leaves.dispose();
  }

  /** Returns the box that is taken now. */
  private draw(
    story: Story,
    screen: Screen,
    robots: readonly Standing[],
    taken: readonly Box[],
    calm: boolean,
  ): Box[] {
    const { kind, team, own, points, at, age } = story;
    const { rise, scale, strength } = stanceAt(story, calm);
    if (kind === 'tree') {
      const free = this.leaves.find(({ mesh }) => !mesh.visible);
      free?.place(at, age, own, screen.distanceTo(at), calm, strength);
    }
    const place = screen.find(at);
    // What the opponent does outside of the picture is no news. Own news waits at the edge.
    if (!own && !place.isSeen) return [];

    const line = clamp(screen.height * TEXT.share, TEXT.least, TEXT.most);
    const full = line * sizeOf(points) * (own ? 1 : OTHER.size);
    const sign: Sign = { kind, team, text: textOf(story), word: own ? 'YOU' : this.others[team] };
    const size = this.painter.extent(sign, full);
    const spot = this.spots.get(story);
    // The edge of the picture is no push: a text that waited there must find its place again.
    const { y: free } = inside({ ...size, x: place.x, y: place.y - rise * full }, screen.room);
    const wish: Wish = {
      ...size,
      x: place.x,
      y: free + (spot?.pushed ?? 0),
      gap: screen.pixels(BESIDE, at) + line * 0.2,
    };
    const other = kind === 'penalty' ? robots.find((robot) => robot.team !== team) : undefined;
    const inwards: Side = place.x > screen.width / 2 ? -1 : 1;
    const side =
      spot?.side ??
      (other && awayFrom(other, at, screen)) ??
      chooseSide(wish, inwards, taken, screen.room);
    const box = placeSign(wish, side, taken, screen.room);
    this.spots.set(story, { side, pushed: box.y - free });
    const stand = { x: box.x, y: box.y, height: full * scale };
    this.painter.sign(sign, { ...stand, strength: strength * (own ? 1 : OTHER.strength) }, place);
    return [box];
  }

  /** Each stands over its place, and higher when another one is there. */
  private drawStakes(stakes: readonly StakeMark[], screen: Screen, taken: Box[]): void {
    const height = clamp(screen.height * STAKE.share, STAKE.least, STAKE.most);
    const near = [...stakes].sort((a, b) => screen.distanceTo(a.at) - screen.distanceTo(b.at));
    for (const { at, points } of near) {
      const place = screen.find(at);
      if (!place.isSeen) continue;
      const size = this.painter.stakeExtent(points, height);
      const y = place.y - size.halfHeight - screen.pixels(STAKE.over, at);
      const wish = { ...size, x: place.x, y, gap: -size.halfWidth };
      const box = placeSign(wish, 1, taken, screen.room);
      this.painter.stake(points, { x: box.x, y: box.y, height, strength: 1 });
      taken.push(box);
    }
  }

  private drawNumbers({ rooms, keepClear }: Measured, screen: Screen, taken: Box[]): void {
    const height = clamp(screen.height * NUMBER.share, NUMBER.least, NUMBER.most);
    const sizeOf = ({ mm }: RoomMark): Size => this.painter.numberExtent(textFor(mm), height);
    const clear = keepClear.map((corners) => boxAround(corners, screen));
    this.numbers = placeNumbers(rooms, screen, sizeOf, [...taken, ...clear], this.numbers);
    for (const { x, y, room, target } of this.numbers) {
      const stand = { x, y, height, strength: 1 };
      this.painter.number(textFor(room.mm), stand, room.tight, target);
    }
  }

  private mark({ team, at: [x, , z] }: Standing, screen: Screen): Box[] {
    const at: Vec3 = [x, MARK.up, z];
    const far = screen.distanceTo(at);
    const strength = clamp((far - MARK_FROM) / (MARK_CLEAR - MARK_FROM), 0, 1);
    const place = screen.find(at);
    if (strength === 0 || !place.isSeen) return [];
    const size = clamp(screen.height * MARK.share, MARK.least, MARK.most);
    const stand = { x: place.x, y: place.y - size };
    this.painter.mark(team, { ...stand, height: size, strength });
    return [{ ...stand, halfWidth: size, halfHeight: size }];
  }

  private rehearse(): void {
    this.rehearsal--;
    const unseen = { x: 0, y: 0, height: 1, strength: 0 };
    this.painter.sign({ kind: 'gain', team: 'blue', text: '+0', word: '' }, unseen);
    for (const leaves of this.leaves) leaves.place([0, -9, 0], 0, true, 1, true, 0);
  }
}

/** Whole millimetres, rounded down like everywhere: 21.7 is less than 22. */
const textFor = (mm: number): string => `${Math.floor(mm)}`;

/** The card of a hit stands at the robot that pays, and must not lie on the one beside it. */
function awayFrom(other: Standing, at: Vec3, screen: Screen): Side | undefined {
  if (Math.hypot(other.at[0] - at[0], other.at[2] - at[2]) > TOUCHING) return undefined;
  const way = screen.find(at).x - screen.find(other.at).x;
  if (Math.abs(way) < BESIDE_EACH_OTHER) return undefined;
  return way > 0 ? 1 : -1;
}
