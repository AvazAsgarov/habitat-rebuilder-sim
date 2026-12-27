/** Puts the picture together: one lasting place, a match or the menu, and an eye for each player. */
import {
  NeutralToneMapping,
  PCFShadowMap,
  WebGLRenderer,
  type MeshStandardMaterial,
  type Object3D,
} from 'three';
import type { Clip } from '../modes/clips';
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
import { breathe, portions } from './breathe';
import { FrameBlender } from './frames';
import { drawHands, Hands } from './hands';
import { Match } from './match';
import { MenuShow } from './menu-show';
import { Pieces } from './pieces';
import { LEVELS, pixelRatio, QualityGovernor } from './quality';
import { ReplayPicture } from './replay-picture';
import { RobotModel } from './robots/model';
import { RobotShelf } from './robots/shelf';
import { HAZE, Seats } from './seats';
import { surfaceMaterial } from './shade/surface';
import { allAtOnce, type Steps } from './steps';
import type {
  Covered,
  Edges,
  GameView,
  IdleOptions,
  Overview,
  ReplayCamera,
  SpotWalk,
  ViewOptions,
  ViewStats,
} from './types';
import { Venue } from './world/venue';

/** Milliseconds per picture that the menu can spare to draw the robots that are not on screen. */
const SPARE = 5;
/** Things that go to the graphics card together before the first picture. */
const HANDFUL = 4;

const CALM = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const isCalm = (): boolean => CALM?.matches ?? false;

/** Opening the graphics card takes the driver a moment, so it can be done on its own. */
export function openCard(canvas: HTMLCanvasElement): WebGLRenderer {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    stencil: false,
  });
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setClearColor(HAZE);
  // Two halves count as one picture.
  renderer.info.autoReset = false;
  return renderer;
}

/** What a view is made of, and what takes a moment to build. */
interface Parts {
  readonly renderer: WebGLRenderer;
  readonly arena: Arena;
  readonly hands: Hands;
  readonly drill: DrillField;
  readonly replay: ReplayPicture;
}

/** In steps, because the menu in front of it has to answer in the meantime. */
export function* buildParts(canvas: HTMLCanvasElement, options: ViewOptions): Steps<Parts> {
  const renderer = openCard(canvas);
  yield;
  const arena = yield* Arena.build(renderer);
  yield;
  const hands = new Hands(yield* drawHands());
  yield;
  const drill = new DrillField(arena.floorShade);
  yield;
  const replay = new ReplayPicture(options, isCalm, arena.containers);
  return { renderer, arena, hands, drill, replay };
}

export class View implements GameView {
  /** The other people and things in the hall. */
  private readonly venue = new Venue(isCalm);
  /** Settles when the graphics card is ready for the part of the hall that was built last. */
  private fitting: Promise<void> | null = null;
  private readonly contacts = new ContactShadows(56);
  private readonly renderer: WebGLRenderer;
  private readonly arena: Arena;
  private readonly hands: Hands;
  private readonly drill: DrillField;
  private readonly replay: ReplayPicture;
  private readonly menu = new MenuShow(isCalm);
  private readonly seats: Seats;
  private readonly robotMaterial: MeshStandardMaterial;
  private readonly governor: QualityGovernor;
  private readonly blender = new FrameBlender<SessionStatus>();
  private readonly shelf = new RobotShelf();
  /** All robots are drawn. */
  private isStocked = false;
  /** Floor, walls and reflections are drawn once, on the graphics card. */
  private readonly painted: Promise<void>;
  private match: Match | null = null;
  /** The match has the robots of the one before it: the graphics card has drawn them already. */
  private isAgain = false;
  /** The result is on the screen: nobody aims any more, and nobody looks for a robot. */
  private isOver = false;
  private lastMs = NaN;
  private leftOutMs = -Infinity;
  private frameMs = 1000 / 60;
  private width = 1;
  private height = 1;
  private rem = 16;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private options: ViewOptions,
    parts = allAtOnce(buildParts(canvas, options)),
  ) {
    this.renderer = parts.renderer;
    this.arena = parts.arena;
    this.hands = parts.hands;
    this.drill = parts.drill;
    this.replay = parts.replay;
    this.governor = new QualityGovernor(options.quality);
    this.painted = this.arena.paint();
    this.robotMaterial = surfaceMaterial(
      { vertexColors: true, roughness: 1, metalness: 1 },
      { perVertex: true },
    );
    const { scene } = this.arena;
    scene.add(this.contacts.mesh, this.hands.group, ...this.drill.groups);
    scene.add(this.replay.group, this.replay.eye.group, this.venue.group);
    this.seats = new Seats(options, isCalm, scene);
    this.applyLevel();
    canvas.addEventListener('webglcontextrestored', this.restore);
  }

  /** Settles when the graphics card has translated the programs for what was built last. */
  async ready(part: Object3D = this.arena.scene): Promise<void> {
    await this.painted;
    const { renderer } = this;
    const rest = portions();
    const translated: Promise<unknown>[] = [];
    for (const child of [...part.children]) {
      translated.push(renderer.compileAsync(child, this.seats.of().camera, this.arena.scene));
      await rest();
    }
    await Promise.all(translated);
    // three.js asks each program for its inputs when it is used first: all at once in one picture.
    for (const program of [...(renderer.info.programs ?? [])]) {
      program.getUniforms();
      await rest();
    }
  }

  async firstPicture(): Promise<void> {
    const { venue } = this;
    if (this.isAgain && venue.isReady) return;
    await this.fitting;
    // Whoever starts at once waits for the hall as well. In the match there is no time for it.
    for (const rest = portions(); !venue.isReady; await rest()) venue.work(SPARE);
    await this.ready();
    if (this.menu.isOn) await this.unpack();
    // The wait before it and behind it says nothing about how fast this computer draws.
    this.lastMs = NaN;
    this.render(performance.now());
    await this.cardIsDone();
    this.lastMs = NaN;
  }

  /**
   * The first drawing of a thing takes many times as long as every later one: its shape and its
   * textures go to the graphics card. All of them together would hold up the menu, so before its
   * first picture a few at a time are drawn, into one pixel that nobody gets to see. Their shadows
   * can wait: by then the graphics card has the shapes. Between two of them the page goes on, but no
   * match can load and be hidden here by mistake: `Stage` lets none begin before the first picture.
   */
  private async unpack(): Promise<void> {
    this.move(performance.now());
    const { children } = this.arena.scene;
    const things = children.filter((child) => child.visible && !('isLight' in child));
    await breathe();
    const rest = portions();
    for (let i = 0; i < things.length; i += HANDFUL) {
      const now = things.slice(i, i + HANDFUL);
      const others = things.filter((thing) => thing.visible && !now.includes(thing));
      for (const other of others) other.visible = false;
      this.drawPixel();
      for (const other of others) other.visible = true;
      await rest();
    }
    this.arena.moveShadows();
  }

  /** A picture is only ordered when `render` returns. The graphics card tells when it is done. */
  private async cardIsDone(): Promise<void> {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    // A card that was lost answers null, and the page has to go on.
    while (mark && gl.getSyncParameter(mark, gl.SYNC_STATUS) === gl.UNSIGNALED) await breathe();
    gl.deleteSync(mark);
  }

  drawRobot(robotId: string, team: Team): Promise<void> {
    return this.shelf.draw(robotId, team);
  }

  load(setup: WorldSetup, players: readonly Team[]): void {
    const before = this.menu.isOn ? [] : (this.match?.robots ?? []);
    this.menu.end();
    this.isAgain =
      setup.robots.length === before.length &&
      setup.robots.every(({ robotId, team }, i) => {
        const { robot, team: side } = before[i]!;
        return robot.id === robotId && side === team;
      });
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
    this.venue.show(status);
    this.blender.push(this.dress(scene, status), atMs, status.elapsed * 1000, status);
  }

  show(scene: SceneFrame, status: SessionStatus): void {
    if (!this.played) return;
    this.venue.show(status);
    this.blender.set(this.dress(scene, status), status);
    this.replay.show();
  }

  lookAt(clip: Clip, decision: SceneFrame): void {
    if (this.played) this.replay.lookAt(clip, decision, this.played, this.seats.of(clip.team).team);
  }

  lookFrom(camera: ReplayCamera, player?: Team): void {
    if (this.played) this.replay.lookFrom(camera, this.seats.of(player).team);
  }

  lookOver(place: Overview): void {
    if (this.played) this.replay.lookOver(place);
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

  resize(width: number, height: number, rem: number): void {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.rem = rem;
    this.governor.settle();
    this.applySize();
  }

  leaveOut(nowMs: number): void {
    this.leftOutMs = nowMs;
  }

  render(nowMs: number): void {
    const { match, menu, blender, replay } = this;
    this.move(nowMs);
    // Not with the first picture of the menu: somebody waits for that one.
    const mayRehearse = !replay.isOn && (!menu.isOn || this.isStocked);
    // A new match has no positions yet. Until they come, the last picture stays.
    if (blender.ready) this.draw(mayRehearse && replay.rehearse());
    if (menu.isOn && match) this.isStocked = this.shelf.work(SPARE, this.seats.of().team);
    // The menu gets the hall ready after the robots. In a match it only goes on with it after a
    // change of the quality.
    if (menu.isOn ? this.isStocked : !this.venue.isReady) this.buildHall();
  }

  /** Puts everything and every camera where it is at this moment. */
  private move(nowMs: number): void {
    const passed = Number.isNaN(this.lastMs) ? 1000 / 60 : Math.max(0, nowMs - this.lastMs);
    this.lastMs = nowMs;
    if (passed > 0 && passed < 1000) this.frameMs += (passed - this.frameMs) * 0.05;
    const waited = Math.min(passed, nowMs - this.leftOutMs);
    if (this.governor.update(waited, this.venue.isFull)) this.applyLevel();

    const { match, menu, blender, replay } = this;
    const dt = Math.min(passed / 1000, 0.1);
    const showTime = menu.isOn ? menu.run(dt) : 0;
    if (menu.isOn) blender.set(menu.frame(showTime));
    const hasMoved = blender.sample(nowMs);
    this.seats.update(dt);
    if (match) {
      match.show(blender.ready);
      if (blender.ready && hasMoved) this.place(match, dt);
      const hands = blender.note?.rescues;
      if (blender.ready && this.hands.update(match.robots, hands, blender))
        this.arena.moveShadows();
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
    this.hands.dispose();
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
    this.replay.begin(this.match, this.hands, players[0]!);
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

  private place(match: Match, dt: number): void {
    match.place();
    this.arena.moveShadows();
    const { robots, scene } = match;
    castContacts(this.contacts, robots, match.pieces.kinds, scene);
    for (const eye of this.seats.all) {
      const own = match.own(eye.team);
      if (own) eye.placeAim(own, match.pieces.kinds, scene.pieces, dt);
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

  /** Builds a little of the hall. A part that is done waits until its programs are translated. */
  private buildHall(): void {
    if (this.fitting || !this.venue.work(SPARE)) return;
    this.fitting = this.ready(this.venue.group).then(() => void (this.fitting = null));
  }

  /** Under the next picture, which covers it at once. */
  private rehearseHall(): void {
    this.venue.rehearse(() => this.drawPixel());
  }

  private drawPixel(): void {
    const { renderer, seats } = this;
    renderer.setScissor(0, 0, 1, 1);
    renderer.setScissorTest(true);
    seats.drawEye(renderer, seats.of());
    renderer.setScissorTest(false);
  }

  /** What stands on the picture: points in a match, and in a replay the numbers of the pieces. */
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
    if (!this.fitting) this.rehearseHall();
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
    const { width, height, rem, renderer } = this;
    const ratio = pixelRatio(this.governor.level, width, height, globalThis.devicePixelRatio || 1);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    this.drill.resize(width * ratio, height * ratio);
    this.seats.resize(width, height, ratio, rem);
    this.replay.resize(width, height, ratio, rem);
  }

  private readonly restore = (): void => void this.arena.paint();
}
