/**
 * The hall on the day of a match: barriers, a scoreboard, tables of other teams and people who
 * watch. All of it is scenery, and it is built part by part when a part is wanted for the first
 * time. The quality of the picture decides which of them there is time for.
 */
import { Group, type Material, type Mesh } from 'three';
import type { Moment, SessionStatus } from '../../../modes/types';
import type { Vec3 } from '../../../shared/math';
import { MAT_THICKNESS, type Team } from '../../../spec/field';
import { LAYERS } from '../../layers';
import { goOn, type Steps } from '../../steps';
import { Scoreboard } from './board';
import type { Scene } from './corner';
import { Crowd } from './crowd';
import { BOARD } from './furniture';
import { furnish } from './furnish';
import { buildGroundShade, meetTeams, type GroundShade } from './ground-shade';
import { partsFor, type HallPart } from './parts';
import { BOARD_PLACE, crewsOf, pitsOf, ringOf, sittersOf, stepsOf, watchersOf } from './plan';

const SCENES: Record<HallPart['id'], () => Scene> = {
  ring: ringOf,
  watchers: watchersOf,
  pits: pitsOf,
  crews: crewsOf,
  steps: stepsOf,
  sitters: sittersOf,
};

interface Built {
  readonly meshes: readonly Mesh[];
  readonly crowd: Crowd | null;
  readonly shade: GroundShade;
}

function* build(id: HallPart['id']): Steps<Built> {
  const { things, people, spots } = SCENES[id]();
  const shade = buildGroundShade(spots);
  const meshes: Mesh[] = [shade];
  if (things.length > 0) meshes.push(yield* furnish(things));
  const crowd = people.length > 0 ? yield* Crowd.gather(people, id.length) : null;
  if (crowd) meshes.push(crowd.mesh);
  for (const mesh of meshes) {
    mesh.matrixAutoUpdate = false;
    mesh.layers.set(LAYERS.scenery);
    // Before the walls, but after everything on the field: what is hidden costs almost nothing.
    if (mesh !== shade) mesh.renderOrder = 7;
  }
  return { meshes, crowd, shade };
}

export class Venue {
  readonly group = new Group();
  private readonly built = new Map<HallPart['id'], Built>();
  private readonly board = new Scoreboard();
  /** Built, but never drawn. Nobody gets to see these. */
  private readonly unseen = new Set<HallPart['id']>();
  /** The part that is being built. */
  private task: { readonly id: HallPart['id']; readonly steps: Steps<Built> } | null = null;
  private wanted: readonly HallPart[] = [];
  /** What the next match will want. */
  private expected: readonly HallPart[] = [];
  private teams: readonly Team[] = [];
  private status: SessionStatus | null = null;
  private isPaused = false;

  constructor(private readonly isCalm: () => boolean) {
    const [x, y, z] = BOARD_PLACE;
    const front = z + BOARD.depth / 2 + 0.002;
    this.board.mesh.position.set(x, y + BOARD.middle - MAT_THICKNESS, front);
    this.board.mesh.renderOrder = 7;
    this.board.mesh.layers.set(LAYERS.scenery);
    this.board.mesh.visible = false;
    this.group.add(this.board.mesh);
    this.choose(false, 0);
  }

  /** Whether there is anything to see but the room. */
  get isFull(): boolean {
    return this.wanted.length > 0;
  }

  /** Whether everything that is wanted now has been built. */
  get isReady(): boolean {
    return this.wanted.every(({ id }) => this.built.has(id));
  }

  /** Whether people have come, and how many milliseconds of a picture there are for the hall. */
  choose(hasCrowd: boolean, budget: number): void {
    this.expected = partsFor(budget);
    this.wanted = hasCrowd ? this.expected : [];
    this.show(this.status);
    this.showWanted();
  }

  /** A match begins: the teams that play send their drivers. */
  begin(teams: readonly Team[]): void {
    this.teams = teams;
    for (const built of this.built.values()) this.meet(built);
  }

  /**
   * Builds for about this many milliseconds, first what is wanted now. Returns true when a part has
   * been finished.
   */
  work(ms: number): boolean {
    const next = [...this.wanted, ...this.expected].find(({ id }) => !this.built.has(id));
    if (!next) return false;
    this.task ??= { id: next.id, steps: build(next.id) };
    const { id, steps } = this.task;
    const built = goOn(steps, ms);
    if (!built) return false;
    this.task = null;
    this.built.set(id, built);
    this.unseen.add(id);
    this.group.add(...built.meshes);
    this.meet(built);
    this.showWanted();
    return true;
  }

  /**
   * The first drawing of something takes many times as long as every later one. So `draw` makes a
   * picture of the new parts that nobody gets to see. From then on they can be shown.
   */
  rehearse(draw: () => void): void {
    if (this.unseen.size === 0) return;
    const meshes = [...this.unseen].flatMap((id) => this.meshesOf(id));
    const culled = meshes.filter(({ frustumCulled }) => frustumCulled);
    for (const mesh of meshes) mesh.visible = true;
    for (const mesh of culled) mesh.frustumCulled = false;
    draw();
    for (const mesh of culled) mesh.frustumCulled = true;
    this.unseen.clear();
    this.showWanted();
  }

  /** The time and the score of the moment in the picture. Without a match the board is dark. */
  show(status: SessionStatus | null): void {
    this.status = status;
    if (this.isFull) this.board.show(status);
  }

  celebrate(moments: readonly Moment[]): void {
    if (moments.some(({ kind, rule }) => kind === 'gain' && rule === 'S-TREE')) this.cheer(0.45);
  }

  /** From 0 to 1: how many of the people it moves. */
  cheer(strength: number): void {
    if (this.isCalm()) return;
    for (const crowd of this.crowds) crowd.cheer(strength);
  }

  pause(isPaused: boolean): void {
    this.isPaused = isPaused;
  }

  /** `focus` is what people came to see, such as a robot. */
  update(seconds: number, focus: Vec3 | null): void {
    if (this.isPaused || this.isCalm()) return;
    for (const crowd of this.crowds) crowd.update(seconds, focus);
  }

  dispose(): void {
    for (const { meshes, crowd } of this.built.values()) {
      crowd?.dispose();
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        (mesh.material as Material).dispose();
      }
    }
    this.built.clear();
    this.unseen.clear();
    this.task = null;
    this.board.dispose();
    this.group.clear();
  }

  /** Everybody who can be seen. */
  private get crowds(): readonly Crowd[] {
    return this.wanted.flatMap(({ id }) => this.built.get(id)?.crowd ?? []);
  }

  private meet({ crowd, shade }: Built): void {
    crowd?.meet(this.teams);
    meetTeams(shade, this.teams);
  }

  /** The scoreboard stands on the furniture of the ring. */
  private meshesOf(id: HallPart['id']): readonly Mesh[] {
    const { meshes } = this.built.get(id)!;
    return id === 'ring' ? [...meshes, this.board.mesh] : meshes;
  }

  private showWanted(): void {
    const ids = new Set(this.wanted.map(({ id }) => id));
    for (const id of this.built.keys()) {
      const isShown = ids.has(id) && !this.unseen.has(id);
      for (const mesh of this.meshesOf(id)) mesh.visible = isShown;
    }
  }
}
