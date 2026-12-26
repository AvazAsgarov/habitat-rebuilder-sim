/** Puts the picture together: one lasting place, a match or the menu, and an eye for each player. */
import { NeutralToneMapping, PCFShadowMap, WebGLRenderer, type MeshStandardMaterial } from 'three';
import type { Clip } from '../modes/clips';
import type { Mark } from '../modes/drill';
import type { Moment, SessionStatus } from '../modes/types';
import type { Track } from '../replay/track';
import { getRobot } from '../robots/index';
import type { Vec3 } from '../shared/math';
import type { SceneFrame, WorldSetup } from '../sim/types';
import type { Team } from '../spec/field';
import type { PieceKind } from '../spec/pieces';
import { Arena } from './arena';
import type { Cameraman } from './cameraman';
import { castContacts } from './contacts';
import { ContactShadows } from './decals';
import { DrillField } from './drill-field';
import { FrameBlender } from './frames';
import { Match } from './match';
import { MenuShow } from './menu-show';
import { Pieces } from './pieces';
import { LEVELS, pixelRatio, QualityGovernor } from './quality';
import { ReplayPicture } from './replay-picture';
import { RobotModel } from './robots/model';
import { RobotShelf } from './robots/shelf';
import { HAZE, Seats } from './seats';
import { surfaceMaterial } from './shade/surface';
import type {
  Covered,
  Edges,
  GameView,
  IdleOptions,
  ReplayCamera,
  SpotWalk,
  ViewOptions,
  ViewStats,
} from './types';
import { Venue } from './world/venue';

/** Milliseconds per picture that the menu can spare to draw the robots that are not on screen. */
const SPARE = 5;

const CALM = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const isCalm = (): boolean => CALM?.matches ?? false;

export class View implements GameView {
  private readonly renderer: WebGLRenderer;
  private readonly arena: Arena;
  /** The other people and things in the hall. */
  private readonly venue = new Venue(isCalm);
  private readonly contacts = new ContactShadows(56);
  private readonly drill: DrillField;
  private readonly replay: ReplayPicture;
  private readonly menu = new MenuShow(isCalm);
  private readonly seats: Seats;
  private readonly robotMaterial: MeshStandardMaterial;
  private readonly governor: QualityGovernor;
  private readonly blender = new FrameBlender<readonly Mark[]>();
  private readonly shelf = new RobotShelf();
  private match: Match | null = null;
  /** The result is on the screen: nobody aims any more, and nobody looks for a robot. */
  private isOver = false;
  private lastMs = NaN;
  private frameMs = 1000 / 60;
  private width = 1;
  private height = 1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private options: ViewOptions,
  ) {
    const renderer = (this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    }));
    renderer.toneMapping = NeutralToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.setClearColor(HAZE);
    // Two halves count as one picture.
    renderer.info.autoReset = false;

    this.governor = new QualityGovernor(options.quality);
    this.arena = new Arena(renderer);
    this.robotMaterial = surfaceMaterial(
      { vertexColors: true, roughness: 1, metalness: 1 },
      { perVertex: true },
    );
    this.drill = new DrillField(this.arena.floorShade);
    this.replay = new ReplayPicture(options, isCalm, this.arena.containers);
    const { scene } = this.arena;
    scene.add(this.contacts.mesh, ...this.drill.groups, this.replay.group, this.replay.eye.group);
    scene.add(this.venue.group);
    this.seats = new Seats(options, isCalm, scene);
    this.applyLevel();
    // The driver translates the programs in the background while the match is being built.
    renderer.compile(scene, this.seats.of().camera);
    canvas.addEventListener('webglcontextrestored', this.restore);
  }

  load(setup: WorldSetup, players: readonly Team[]): void {
    this.menu.end();
    this.build(setup, players);
    for (const { robotId, team } of setup.robots) this.shelf.finish(robotId, team);
    this.venue.begin(setup.robots.map(({ team }) => team));
  }

  showIdle(robotId: string, options: IdleOptions = {}): void {
    const setup = this.menu.begin(robotId, options);
    this.build(setup, [setup.robots[0]!.team]);
  }

  push(scene: SceneFrame, status: SessionStatus, atMs: number): void {
    if (!this.played) return;
    if (this.replay.isOpen) this.endReplay();
    const { elapsed, drill } = status;
    this.venue.show(status);
    this.blender.push(this.dress(scene, status), atMs, elapsed * 1000, drill?.marks);
  }

  show(scene: SceneFrame, status: SessionStatus): void {
    if (!this.played) return;
    this.venue.show(status);
    this.blender.set(this.dress(scene, status), status.drill?.marks);
    this.replay.show();
  }

  lookAt(clip: Clip, decision: SceneFrame): void {
    if (this.played) this.replay.lookAt(clip, decision, this.played, this.seats.of(clip.team).team);
  }

  lookFrom(camera: ReplayCamera, player?: Team): void {
    if (this.played) this.replay.lookFrom(camera, this.seats.of(player).team);
  }

  walk(walk: SpotWalk): void {
    this.replay.eye.cameraman.walk(walk);
  }

  mark(clip: Clip | null): void {
    if (this.match) this.replay.mark(clip, this.match);
  }

  forget(): void {
    for (const { effects } of this.seats.all) effects.forget();
  }

  setGhost(track: Track | null): void {
    if (this.played) this.drill.setGhost(track, this.seats.of().team, this.shelf);
  }

  celebrate(moments: readonly Moment[]): void {
    if (!this.played) return;
    for (const { effects } of this.seats.all) effects.show(moments);
    this.venue.celebrate(moments);
  }

  coverMatch(edges: Edges, player?: Team): void {
    if (!player) this.replay.eye.edges = edges;
    if (player || this.seats.all.length === 1) this.seats.of(player).edges = edges;
  }

  goRound(tree: Vec3 | null, covered: Covered, player?: Team): void {
    if (!this.played) return;
    if (!this.isOver) this.venue.cheer(0.8);
    this.isOver = true;
    this.drill.end();
    const eye = this.seats.of(player);
    eye.cameraman.goRound(tree, covered);
    this.seats.grow(eye);
  }

  pause(paused: boolean): void {
    for (const { effects } of this.seats.all) effects.pause(paused);
    this.venue.pause(paused);
  }

  turn(right: number, down: number, player?: Team): void {
    const holder = this.menu.isOn ? this.menu : this.cameramanOf(player);
    holder.turn(right / this.height, down / this.height);
  }

  zoom(factor: number, x: number, y: number): void {
    if (!this.menu.isOn) return this.cameramanOf(this.playerAt(x)).zoom(factor);
    const at = [(2 * x) / this.width - 1, 1 - (2 * y) / this.height] as const;
    this.menu.zoom(factor, at, this.width / this.height);
  }

  letGo(player?: Team): boolean {
    if (!this.menu.isOn) return this.cameramanOf(player).letGo();
    this.menu.letGo();
    return false;
  }

  isFree(player?: Team): boolean {
    return this.cameramanOf(player).isFree;
  }

  playerAt(x: number): Team {
    return this.seats.at(x).team;
  }

  setOptions(options: ViewOptions): void {
    const before = this.options;
    const { level } = this.governor;
    this.options = options;
    this.governor.set(options.quality);
    if (level !== this.governor.level) this.applyLevel();
    if (before.crowd !== options.crowd) this.furnish();
    this.seats.setOptions(options);
    if (before.pieceLook !== options.pieceLook) this.match?.pieces.setLook(options.pieceLook);
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.governor.settle();
    this.applySize();
  }

  render(nowMs: number): void {
    const passed = Number.isNaN(this.lastMs) ? 1000 / 60 : Math.max(0, nowMs - this.lastMs);
    this.lastMs = nowMs;
    if (passed > 0 && passed < 1000) this.frameMs += (passed - this.frameMs) * 0.05;
    if (this.governor.update(passed, this.venue.isFull)) this.applyLevel();

    const { match, menu, blender, replay } = this;
    const dt = Math.min(passed / 1000, 0.1);
    const showTime = menu.isOn ? menu.run(dt) : 0;
    if (menu.isOn) blender.set(menu.frame(showTime));
    const hasMoved = blender.sample(nowMs);
    this.seats.update(dt);
    if (match) {
      match.show(blender.ready);
      if (blender.ready && hasMoved) this.place(match);
      if (blender.ready && replay.isOn) replay.update(match, hasMoved, dt);
      this.moveCameras(match, showTime, dt);
      const { camera, team } = this.seats.of();
      this.drill.update(match, match.own(team), blender, camera, dt);
      // Not cut short: after a hidden tab the news have to know how long nobody was looking.
      this.drawSigns(match, passed / 1000);
      // A replay that stands still is a frozen moment for everybody.
      if (!replay.isOn) this.venue.update(dt, match.own(team)?.base.position ?? null);
      else if (hasMoved) this.venue.update(dt, null);
    }
    this.draw(blender.ready && !replay.isOn && replay.rehearse());
    // The menu gets everything ready. In a match only the hall can be missing: after another quality.
    const isBusy = menu.isOn && match && !this.shelf.work(SPARE, this.seats.of().team);
    const hasTime = menu.isOn ? !isBusy : !this.venue.isReady;
    if (!hasTime || !this.venue.work(SPARE)) return;
    // The driver translates the programs of the new part while the menu is open.
    this.renderer.compile(this.venue.group, this.seats.of().camera, this.arena.scene);
  }

  stats(): ViewStats {
    const { calls, triangles } = this.renderer.info.render;
    return {
      fps: 1000 / this.frameMs,
      quality: this.governor.level,
      drawCalls: calls,
      triangles,
    };
  }

  dispose(): void {
    this.canvas.removeEventListener('webglcontextrestored', this.restore);
    this.unload();
    this.shelf.dispose();
    this.arena.dispose();
    this.venue.dispose();
    this.robotMaterial.dispose();
    this.contacts.dispose();
    this.seats.dispose();
    this.drill.dispose();
    this.replay.dispose();
    this.renderer.dispose();
  }

  /** The match on the screen. In the menu there is none. */
  private get played(): Match | null {
    return this.menu.isOn ? null : this.match;
  }

  private cameramanOf(player?: Team): Cameraman {
    return (this.replay.isOn ? this.replay.eye : this.seats.of(player)).cameraman;
  }

  private build(setup: WorldSetup, players: readonly Team[]): void {
    const { scene, beads } = this.arena;
    const robots = setup.robots.map(
      ({ robotId, team }) =>
        new RobotModel(team, getRobot(robotId), this.shelf.get(robotId, team), this.robotMaterial),
    );
    const kinds = setup.pieces.map((piece) => piece.kind);
    const pieces = this.unload(kinds) ?? new Pieces(kinds, beads, this.options.pieceLook);
    this.match = new Match(setup, pieces, robots, this.blender);
    scene.add(...this.match.meshes);
    this.isOver = false;
    this.seats.begin(players);
    this.furnish();
    this.venue.show(null);
    this.replay.begin(this.match, players[0]!);
    this.blender.reset();
    this.drill.begin(players[0]!, this.shelf);
    this.governor.settle();
    this.renderer.compile(scene, this.seats.of().camera);
  }

  /** Clears the match on screen. Returns its pieces when the next one has the same kinds. */
  private unload(next: readonly PieceKind[] = []): Pieces | null {
    const { match } = this;
    if (!match) return null;
    const { pieces, meshes } = match;
    this.match = null;
    this.arena.scene.remove(...meshes);
    if (pieces.kinds.length === next.length && pieces.kinds.every((kind, i) => kind === next[i])) {
      return pieces;
    }
    pieces.dispose();
    return null;
  }

  private place(match: Match): void {
    match.place();
    this.arena.moveShadows();
    const { robots, scene } = match;
    castContacts(this.contacts, robots, match.pieces.kinds, scene);
    for (const eye of this.seats.all) {
      const own = match.own(eye.team);
      if (own) eye.placeAim(own, match.pieces.kinds, scene.pieces);
    }
  }

  private moveCameras(match: Match, showTime: number, dt: number): void {
    const { menu, replay, seats, width, height } = this;
    for (const eye of seats.all) {
      const own = match.own(eye.team);
      eye.showAim(own !== null && !menu.isOn && !this.isOver);
      // During a replay the cameras of the match wait where they are.
      if (own && !menu.isOn && !replay.isOn) eye.follow(own, dt);
    }
    if (menu.isOn) seats.of().look(menu.camera(match, showTime, width, height, dt));
    const watched = replay.isOn && match.own(replay.eye.team);
    if (watched) replay.eye.follow(watched, dt);
  }

  /** What stands on the picture: points in a match, and in a replay the numbers of the pieces. */
  /** Under the picture of the menu, which covers it at once. One pixel of it is enough. */
  private rehearseHall(): void {
    const { renderer, seats, venue } = this;
    venue.rehearse(() => {
      renderer.setScissor(0, 0, 1, 1);
      renderer.setScissorTest(true);
      seats.drawEye(renderer, seats.of());
      renderer.setScissorTest(false);
    });
  }

  private drawSigns(match: Match, seconds: number): void {
    const { replay, menu, isOver, seats } = this;
    if (replay.isOn) return replay.count(match);
    const robots = menu.isOn || isOver ? [] : match.standings;
    seats.all.forEach(({ effects, camera, team, width, height }, i) => {
      const measured = i === 0 ? this.drill.measured(match, match.own(team)) : undefined;
      effects.update(seconds, camera, width, height, robots, measured);
    });
  }

  /** `isRehearsal`: also what only a replay needs, so that its first picture takes no longer. */
  private draw(isRehearsal: boolean): void {
    const { renderer, replay, seats } = this;
    if (this.menu.isOn) this.rehearseHall();
    renderer.info.reset();
    if (replay.isOn) seats.drawEye(renderer, replay.eye);
    else seats.draw(renderer);
    if (replay.isOn || isRehearsal) {
      const { camera } = replay.isOn ? replay.eye : seats.of();
      replay.draw(renderer, this.arena.scene, camera);
    }
  }

  /** The scene with the ghost in it, and with what was broken at that moment. */
  private dress(scene: SceneFrame, { damage, drill }: SessionStatus): SceneFrame {
    this.match!.damage(damage);
    return this.drill.join(scene, drill?.value ?? null);
  }

  /** Back to live play, and to the cameras of the match as they were. */
  private endReplay(): void {
    this.replay.end();
    this.blender.reset();
  }

  private applyLevel(): void {
    this.arena.setDetail(LEVELS[this.governor.level]);
    this.furnish();
    this.applySize();
  }

  /** People come to a match, not to a practice. */
  private furnish(): void {
    const hasCrowd = this.options.crowd === true && !this.menu.isOn;
    this.venue.choose(hasCrowd, this.governor.hall);
  }

  private applySize(): void {
    const { width, height, renderer } = this;
    const ratio = pixelRatio(this.governor.level, width, height, globalThis.devicePixelRatio || 1);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    this.drill.resize(width * ratio, height * ratio);
    this.seats.resize(width, height, ratio);
    this.replay.resize(width, height, ratio);
  }

  private readonly restore = (): void => this.arena.restore();
}
