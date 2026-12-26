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
import { Eye } from './eye';
import { FrameBlender } from './frames';
import { Match } from './match';
import { MenuShow } from './menu-show';
import { Pieces } from './pieces';
import { LEVELS, pixelRatio, QualityGovernor } from './quality';
import { ReplayPicture } from './replay-picture';
import { RobotModel } from './robots/model';
import { RobotShelf } from './robots/shelf';
import { surfaceMaterial } from './shade/surface';
import { Split } from './split';
import type {
  Covered,
  Edges,
  GameView,
  IdleOptions,
  PlayerView,
  ReplayCamera,
  SpotWalk,
  ViewOptions,
  ViewStats,
} from './types';

/** The room behind everything, and the line between two halves. */
const HAZE = 0xdfe3e6;
const INK = 0x15191c;
/** Milliseconds per picture that the menu can spare to draw the robots that are not on screen. */
const SPARE = 5;

const CALM = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const isCalm = (): boolean => CALM?.matches ?? false;

export class View implements GameView {
  private readonly renderer: WebGLRenderer;
  private readonly arena: Arena;
  private readonly contacts = new ContactShadows(56);
  private readonly drill: DrillField;
  private readonly replay: ReplayPicture;
  private readonly menu = new MenuShow(isCalm);
  /** One for each seat, from left to right. The first one looks at the menu as well. */
  private readonly eyes: Eye[] = [];
  /** How many of the seats are taken. */
  private players = 1;
  private readonly split = new Split();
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
  /** Real pixels for each CSS pixel. */
  private ratio = 1;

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
    const { camera } = this.eyeAt(0);
    this.applyLevel();
    // The driver translates the programs in the background while the match is being built.
    renderer.compile(scene, camera);
    canvas.addEventListener('webglcontextrestored', this.restore);
  }

  load(setup: WorldSetup, players: readonly Team[]): void {
    this.menu.end();
    this.build(setup, players);
    for (const { robotId, team } of setup.robots) this.shelf.finish(robotId, team);
  }

  showIdle(robotId: string, options: IdleOptions = {}): void {
    const setup = this.menu.begin(robotId, options);
    this.build(setup, [setup.robots[0]!.team]);
  }

  push(scene: SceneFrame, status: SessionStatus, atMs: number): void {
    if (!this.played) return;
    if (this.replay.isOpen) this.endReplay();
    const { elapsed, drill } = status;
    this.blender.push(this.dress(scene, status), atMs, elapsed * 1000, drill?.marks);
  }

  show(scene: SceneFrame, status: SessionStatus): void {
    if (!this.played) return;
    this.blender.set(this.dress(scene, status), status.drill?.marks);
    this.replay.show();
  }

  lookAt(clip: Clip, decision: SceneFrame): void {
    if (this.played) this.replay.lookAt(clip, decision, this.played, this.eyeOf(clip.team).team);
  }

  lookFrom(camera: ReplayCamera, player?: Team): void {
    if (this.played) this.replay.lookFrom(camera, this.eyeOf(player).team);
  }

  walk(walk: SpotWalk): void {
    this.replay.eye.cameraman.walk(walk);
  }

  mark(clip: Clip | null): void {
    if (this.match) this.replay.mark(clip, this.match);
  }

  forget(): void {
    for (const { effects } of this.seats) effects.forget();
  }

  setGhost(track: Track | null): void {
    if (this.played) this.drill.setGhost(track, this.eyeOf().team, this.shelf);
  }

  celebrate(moments: readonly Moment[]): void {
    if (!this.played) return;
    for (const { effects } of this.seats) effects.show(moments);
  }

  coverMatch(edges: Edges, player?: Team): void {
    if (player || this.players === 1) this.eyeOf(player).edges = edges;
    if (!player) this.replay.eye.edges = edges;
  }

  goRound(tree: Vec3 | null, covered: Covered, player?: Team): void {
    if (!this.played) return;
    this.isOver = true;
    this.drill.end();
    const eye = this.eyeOf(player);
    eye.cameraman.goRound(tree, covered);
    this.split.grow(this.eyes.indexOf(eye), isCalm());
  }

  pause(paused: boolean): void {
    for (const { effects } of this.seats) effects.pause(paused);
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
    return this.eyes[this.split.playerAt(x, this.width)]!.team;
  }

  setOptions(options: ViewOptions): void {
    const before = this.options;
    const { level } = this.governor;
    this.options = options;
    this.governor.set(options.quality);
    if (level !== this.governor.level) this.applyLevel();
    this.eyes.forEach((eye, i) => eye.setView(this.viewOf(i)));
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
    if (this.governor.update(passed)) this.applyLevel();

    const { match, menu, blender, replay } = this;
    const dt = Math.min(passed / 1000, 0.1);
    const showTime = menu.isOn ? menu.run(dt) : 0;
    if (menu.isOn) blender.set(menu.frame(showTime));
    const hasMoved = blender.sample(nowMs);
    this.split.update(dt);
    if (match) {
      match.show(blender.ready);
      if (blender.ready && hasMoved) this.place(match);
      if (blender.ready && replay.isOn) replay.update(match, hasMoved, dt);
      this.moveCameras(match, showTime, dt);
      const [{ camera, team }] = this.seats;
      this.drill.update(match, match.own(team), blender, camera, dt);
      // Not cut short: after a hidden tab the news have to know how long nobody was looking.
      this.drawSigns(match, passed / 1000);
    }
    this.draw(blender.ready && !replay.isOn && replay.rehearse());
    if (menu.isOn && match) this.shelf.work(SPARE, this.eyeOf().team);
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
    this.robotMaterial.dispose();
    this.contacts.dispose();
    for (const eye of this.eyes) eye.dispose();
    this.drill.dispose();
    this.replay.dispose();
    this.renderer.dispose();
  }

  /** The match on the screen. In the menu there is none. */
  private get played(): Match | null {
    return this.menu.isOn ? null : this.match;
  }

  /** The eyes of those who play. */
  private get seats(): readonly [Eye, ...Eye[]] {
    return this.eyes.slice(0, this.players) as [Eye, ...Eye[]];
  }

  /** Without a player, or for a robot that nobody drives: the first one. */
  private eyeOf(player?: Team): Eye {
    const { seats } = this;
    return seats.find(({ team }) => team === player) ?? seats[0];
  }

  private cameramanOf(player?: Team): Cameraman {
    return (this.replay.isOn ? this.replay.eye : this.eyeOf(player)).cameraman;
  }

  /** The eye is made when somebody sits here for the first time. */
  private eyeAt(seat: number): Eye {
    const known = this.eyes[seat];
    if (known) return known;
    const eye = new Eye(this.viewOf(seat), isCalm);
    this.eyes.push(eye);
    this.arena.scene.add(eye.group);
    return eye;
  }

  private viewOf(seat: number): PlayerView {
    const { options } = this;
    return (seat > 0 && options.friend) || options;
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
    this.players = players.length;
    this.split.begin(players.length);
    players.forEach((team, i) => this.eyeAt(i).begin(team, players.length > 1));
    this.replay.begin(this.match, players[0]!);
    this.blender.reset();
    this.drill.begin(players[0]!, this.shelf);
    this.governor.settle();
    this.renderer.compile(scene, this.seats[0].camera);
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
    for (const eye of this.seats) {
      const own = match.own(eye.team);
      if (own) eye.placeAim(own, match.pieces.kinds, scene.pieces);
    }
  }

  private moveCameras(match: Match, showTime: number, dt: number): void {
    const { menu, replay, seats, width, height, ratio } = this;
    this.split.parts(width).forEach((part, i) => seats[i]!.resize(part.width, height, ratio));
    for (const eye of seats) {
      const own = match.own(eye.team);
      eye.showAim(own !== null && !menu.isOn && !this.isOver);
      // During a replay the cameras of the match wait where they are.
      if (own && !menu.isOn && !replay.isOn) eye.follow(own, dt);
    }
    if (menu.isOn) seats[0].look(menu.camera(match, showTime, width, height, dt));
    const watched = replay.isOn && match.own(replay.eye.team);
    if (watched) replay.eye.follow(watched, dt);
  }

  /** What stands on the picture: points in a match, and in a replay the numbers of the pieces. */
  private drawSigns(match: Match, seconds: number): void {
    const { replay, menu, isOver, seats } = this;
    if (replay.isOn) return replay.count(match);
    const robots = menu.isOn || isOver ? [] : match.standings;
    seats.forEach(({ effects, camera, team, width, height }, i) => {
      const measured = i === 0 ? this.drill.measured(match, match.own(team)) : undefined;
      effects.update(seconds, camera, width, height, robots, measured);
    });
  }

  /** `isRehearsal`: also what only a replay needs, so that its first picture takes no longer. */
  private draw(isRehearsal: boolean): void {
    const { renderer, replay, seats } = this;
    renderer.info.reset();
    if (replay.isOn) this.drawEye(replay.eye);
    else if (this.players === 1) this.drawEye(seats[0]);
    else this.drawHalves();
    if (replay.isOn || isRehearsal) {
      const { camera } = replay.isOn ? replay.eye : seats[0];
      replay.draw(renderer, this.arena.scene, camera);
    }
  }

  private drawEye(eye: Eye): void {
    for (const { group } of [...this.eyes, this.replay.eye]) group.visible = group === eye.group;
    this.renderer.render(this.arena.scene, eye.camera);
  }

  private drawHalves(): void {
    const { renderer, seats, width, height } = this;
    const parts = this.split.parts(width);
    const only = (from: number, to: number): void =>
      renderer.setScissor(from, 0, Math.max(0, to - from), height);
    // The graphics chip clears the whole window much faster than a part of it.
    renderer.clear();
    renderer.autoClear = false;
    renderer.setScissorTest(true);
    // Under both edges as well: no gap opens where the window has broken pixels.
    only(parts[0]!.to - 1, parts[1]!.from + 1);
    renderer.setClearColor(INK);
    renderer.clearColor();
    renderer.setClearColor(HAZE);
    parts.forEach((part, i) => {
      if (part.to <= part.from) return;
      renderer.setViewport(part.left, 0, part.width, height);
      only(part.from, part.to);
      this.drawEye(seats[i]!);
    });
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width, height);
    renderer.autoClear = true;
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
    this.applySize();
  }

  private applySize(): void {
    const { width, height, renderer } = this;
    const ratio = (this.ratio = pixelRatio(
      this.governor.level,
      width,
      height,
      globalThis.devicePixelRatio || 1,
    ));
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    this.drill.resize(width * ratio, height * ratio);
    this.replay.resize(width, height, ratio);
  }

  private readonly restore = (): void => this.arena.restore();
}
