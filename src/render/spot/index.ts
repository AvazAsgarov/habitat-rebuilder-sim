/** The spot of a decision in a replay: what is lit there, and the camera that looks at it. */
import { Group, type InstancedMesh, type Mesh, type PerspectiveCamera, type Scene } from 'three';
import type { WebGLRenderer } from 'three';
import type { Clip } from '../../modes/clips';
import type { Vec3 } from '../../shared/math';
import type { SceneFrame, WorldSetup } from '../../sim/types';
import type { Pieces } from '../pieces';
import type { Edges } from '../types';
import { bestAngle } from './angle';
import { Border } from './border';
import { borderOf, evidenceOf, type Evidence } from './evidence';
import { LitCopies, setLit, SpotLight, type Role } from './light';
import { distanceFor, LookRig, roomFor } from './look-rig';
import type { Skins } from './skins';
import { solidsOf } from './solids';

/** What is on the field in this match. */
export interface Stage {
  readonly setup: WorldSetup;
  readonly pieces: Pieces;
  /** Everything that is drawn of each robot. */
  readonly robots: readonly (readonly Mesh[])[];
}

/** The things of one role that are drawn as copies in a common mesh. */
type Copies = ReadonlyMap<InstancedMesh, LitCopies>;

export class Spot {
  readonly group = new Group();
  private readonly light: SpotLight;
  private readonly border = new Border();
  private stage: Stage | null = null;
  private copies: Record<Role, Copies> | null = null;
  private evidence: Evidence | null = null;
  private isRehearsed = false;
  /** Finding the spot takes a moment, and the same scene is often shown again. */
  private found = new WeakMap<Clip, Evidence>();

  constructor(
    isCalm: () => boolean,
    private readonly containers: InstancedMesh,
  ) {
    this.light = new SpotLight(isCalm);
    this.group.add(this.light.group, this.border.mesh);
  }

  begin(stage: Stage): void {
    this.end();
    this.found = new WeakMap();
    if (stage.pieces !== this.stage?.pieces) this.makeCopies(stage.pieces);
    this.stage = stage;
  }

  /** The camera that sees this decision best. `skins` are the things in the picture of now. */
  look(
    clip: Clip,
    decision: SceneFrame,
    then: Skins,
    now: () => Skins,
    { aspect, covered }: { readonly aspect: number; readonly covered: Edges },
  ): LookRig {
    const { setup } = this.stage!;
    const solids = solidsOf(setup, decision);
    const evidence = evidenceOf(clip, setup, solids);
    this.found.set(clip, evidence);
    const { middle, radius, isWhole } = evidence;
    const distance = distanceFor(radius, aspect, roomFor(covered, isWhole));
    const angle = bestAngle(evidence, solids, then, distance);
    return new LookRig(middle, radius, angle, now, isWhole);
  }

  /** The picture shows the decision of this scene, or that of none. */
  mark(clip: Clip | null, scene: SceneFrame): void {
    if (!clip) return this.light.turnOff();
    const { setup } = this.stage!;
    const evidence = this.found.get(clip) ?? evidenceOf(clip, setup, solidsOf(setup, scene));
    this.found.set(clip, evidence);
    if (evidence !== this.evidence) this.dress(evidence);
    const isGain = clip.kind === 'tree' || clip.kind === 'lead';
    this.light.turnOn(
      evidence.touches.map(({ at }) => at),
      isGain,
    );
  }

  /**
   * The graphics card translates a program when it draws with it for the first time, and the picture
   * would hang at the first mistake. So the first picture of all draws everything once, unseen. True
   * when this is that picture: `draw` and `end` have to follow.
   */
  rehearse(): boolean {
    if (this.isRehearsed || !this.stage) return false;
    this.isRehearsed = true;
    const first = this.stage.setup.pieces.length > 0 ? [0] : [];
    const at: Vec3 = [0, 0, 0];
    this.dress({
      ...{ pieces: first, partners: first, robots: [0], bins: [0], border: borderOf('blue') },
      ...{ touches: [{ at, across: at, gap: 0 }], isCounted: false, isWhole: false, holder: null },
      ...{ middle: at, radius: 1 },
    });
    this.light.hint();
    this.border.strength = this.light.power;
    this.showAll();
    return true;
  }

  /** At once, as for another scene. */
  end(): void {
    this.light.goOut();
    this.undress();
  }

  /** The pieces that the picture has to count, while they are lit. */
  get counted(): readonly number[] {
    return this.evidence?.isCounted ? this.evidence.pieces : [];
  }

  /** The robot that holds them, if they are in a hand. */
  get holder(): number | null {
    return this.evidence?.holder ?? null;
  }

  get power(): number {
    return this.light.power;
  }

  resize(width: number, height: number, ratio: number): void {
    this.light.resize(width, height, ratio);
  }

  /** Call it when the things are at their places. */
  update(seconds: number): void {
    this.light.update(seconds);
    this.border.strength = this.light.power;
    if (!this.light.isSeen) return this.undress();
    this.showAll();
  }

  /** On top of the picture that was just drawn. */
  draw(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera): void {
    this.light.draw(renderer, scene, camera);
  }

  dispose(): void {
    this.dropCopies();
    this.light.dispose();
    this.border.dispose();
  }

  /** Copies of what is lit, at the places where the things are now. */
  private showAll(): void {
    const { evidence } = this;
    if (!evidence) return;
    this.showCopies('first', evidence.pieces, []);
    this.showCopies('second', evidence.partners, evidence.bins);
  }

  private dress(evidence: Evidence): void {
    this.undress();
    this.evidence = evidence;
    const { pieces, robots, border, touches } = evidence;
    robots.forEach((robot, i) => {
      // Pieces come first where there are any. Of two robots the first one is to blame.
      const role = pieces.length === 0 && i === 0 ? 'first' : 'second';
      for (const mesh of this.stage!.robots[robot]!) setLit(mesh, role);
    });
    this.border.show(border, touches[0]?.at ?? null);
  }

  private undress(): void {
    if (!this.evidence) return;
    this.evidence = null;
    for (const mesh of this.stage!.robots.flat()) setLit(mesh, null);
    this.showCopies('first', [], []);
    this.showCopies('second', [], []);
    this.border.show(null, null);
  }

  private showCopies(role: Role, pieces: readonly number[], bins: readonly number[]): void {
    const slots = pieces.map((piece) => this.stage!.pieces.slotOf(piece));
    for (const [source, copies] of this.copies![role]) {
      const own = slots.filter(({ mesh }) => mesh === source).map(({ index }) => index);
      copies.show(source === this.containers ? bins : own);
    }
  }

  private makeCopies({ meshes }: Pieces): void {
    this.dropCopies();
    const of = (role: Role, sources: readonly InstancedMesh[]): Copies =>
      new Map(sources.map((source) => [source, new LitCopies(source, role)]));
    this.copies = {
      first: of('first', meshes),
      second: of('second', [...meshes, this.containers]),
    };
    for (const { mesh } of this.allCopies()) this.group.add(mesh);
  }

  private dropCopies(): void {
    for (const copies of this.allCopies()) {
      this.group.remove(copies.mesh);
      copies.dispose();
    }
    this.copies = null;
  }

  private allCopies(): LitCopies[] {
    const { copies } = this;
    return copies ? [...copies.first.values(), ...copies.second.values()] : [];
  }
}
