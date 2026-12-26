/** Puts the picture together: one lasting place, a match or the menu, and the eye of the player. */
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
  private readonly eye: Eye;
  private readonly robotMaterial: MeshStandardMaterial;
  private readonly governor: QualityGovernor;
  private readonly blender = new FrameBlender<readonly Mark[]>();
  private readonly shelf = new RobotShelf();
  private match: Match | null = null;
  private player: Team = 'blue';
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
    renderer.setClearColor(0xdfe3e6);

    this.governor = new QualityGovernor(options.quality);
    this.arena = new Arena(renderer);
    this.robotMaterial = surfaceMaterial(
      { vertexColors: true, roughness: 1, metalness: 1 },
      { perVertex: true },
    );
    this.drill = new DrillField(this.arena.floorShade);
    this.replay = new ReplayPicture(isCalm, this.arena.containers);
    this.eye = new Eye(options.camera, isCalm);
    const { scene } = this.arena;
    scene.add(this.contacts.mesh, this.eye.group, ...this.drill.groups, this.replay.group);
    this.applyLevel();
    // The driver translates the programs in the background while the match is being built.
    renderer.compile(scene, this.eye.camera);
    canvas.addEventListener('webglcontextrestored', this.restore);
  }

  load(setup: WorldSetup, players: readonly Team[]): void {
    this.menu.end();
    this.build(setup, players[0]!);
    for (const { robotId, team } of setup.robots) this.shelf.finish(robotId, team);
  }

  showIdle(robotId: string, options: IdleOptions = {}): void {
    const setup = this.menu.begin(robotId, options);
    this.build(setup, setup.robots[0]!.team);
  }

  push(scene: SceneFrame, status: SessionStatus, atMs: number): void {
    if (!this.played) return;
    if (this.replay.isOn) this.endReplay();
    const { elapsed, drill } = status;
    this.blender.push(this.dress(scene, status), atMs, elapsed * 1000, drill?.marks);
  }

  show(scene: SceneFrame, status: SessionStatus): void {
    if (!this.played) return;
    this.blender.set(this.dress(scene, status), status.drill?.marks);
    this.replay.show(this.eye.cameraman);
  }

  lookAt(clip: Clip, decision: SceneFrame): void {
    const { aspect, edges: covered } = this.eye;
    if (this.played) this.replay.lookAt(clip, decision, this.played, { aspect, covered });
  }

  lookFrom(camera: ReplayCamera): void {
    if (this.played) this.replay.lookFrom(camera, this.eye.cameraman);
  }

  walk(walk: SpotWalk): void {
    this.eye.cameraman.walk(walk);
  }

  mark(clip: Clip | null): void {
    if (this.match) this.replay.mark(clip, this.match);
  }

  forget(): void {
    this.eye.effects.forget();
  }

  setGhost(track: Track | null): void {
    if (this.played) this.drill.setGhost(track, this.player, this.shelf);
  }

  celebrate(moments: readonly Moment[]): void {
    if (this.played) this.eye.effects.show(moments);
  }

  coverMatch(edges: Edges): void {
    this.eye.edges = edges;
  }

  goRound(tree: Vec3 | null, covered: Covered): void {
    if (!this.played) return;
    this.isOver = true;
    this.drill.end();
    this.eye.cameraman.goRound(tree, covered);
  }

  pause(paused: boolean): void {
    this.eye.effects.pause(paused);
  }

  turn(right: number, down: number): void {
    const holder = this.menu.isOn ? this.menu : this.eye.cameraman;
    holder.turn(right / this.height, down / this.height);
  }

  zoom(factor: number, x: number, y: number): void {
    if (!this.menu.isOn) return this.eye.cameraman.zoom(factor);
    const at = [(2 * x) / this.width - 1, 1 - (2 * y) / this.height] as const;
    this.menu.zoom(factor, at, this.width / this.height);
  }

  letGo(): boolean {
    if (!this.menu.isOn) return this.eye.cameraman.letGo();
    this.menu.letGo();
    return false;
  }

  isFree(): boolean {
    return this.eye.cameraman.isFree;
  }

  playerAt(): Team {
    return this.player;
  }

  setOptions(options: ViewOptions): void {
    const before = this.options;
    const { level } = this.governor;
    this.options = options;
    this.governor.set(options.quality);
    if (level !== this.governor.level) this.applyLevel();
    if (before.camera !== options.camera) this.eye.cameraman.choose(options.camera);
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

    const { match, menu, blender, replay, eye, renderer } = this;
    const { scene } = this.arena;
    const dt = Math.min(passed / 1000, 0.1);
    const showTime = menu.isOn ? menu.run(dt) : 0;
    if (menu.isOn) blender.set(menu.frame(showTime));
    const hasMoved = blender.sample(nowMs);
    if (match) {
      match.show(blender.ready);
      if (blender.ready && hasMoved) this.place(match);
      if (blender.ready && replay.isOn) replay.update(match, hasMoved, dt);
      this.moveCamera(match, showTime, dt);
      this.drill.update(match, match.own(this.player), blender, eye.camera, dt);
      // Not cut short: after a hidden tab the news have to know how long nobody was looking.
      this.drawSigns(match, passed / 1000);
    }
    const isRehearsal = blender.ready && !replay.isOn && replay.rehearse();
    renderer.render(scene, eye.camera);
    if (replay.isOn || isRehearsal) replay.draw(renderer, scene, eye.camera);
    if (menu.isOn && match) this.shelf.work(SPARE, this.player);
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
    this.eye.dispose();
    this.drill.dispose();
    this.replay.dispose();
    this.renderer.dispose();
  }

  /** The match on the screen. In the menu there is none. */
  private get played(): Match | null {
    return this.menu.isOn ? null : this.match;
  }

  private build(setup: WorldSetup, player: Team): void {
    const { scene, beads } = this.arena;
    const robots = setup.robots.map(
      ({ robotId, team }) =>
        new RobotModel(team, getRobot(robotId), this.shelf.get(robotId, team), this.robotMaterial),
    );
    const kinds = setup.pieces.map((piece) => piece.kind);
    const pieces = this.unload(kinds) ?? new Pieces(kinds, beads, this.options.pieceLook);
    this.match = new Match(setup, pieces, robots, this.blender);
    scene.add(...this.match.meshes);
    this.player = player;
    this.isOver = false;
    this.replay.begin(this.match);
    this.blender.reset();
    this.drill.begin(player, this.shelf);
    this.eye.effects.reset(player);
    this.eye.cameraman.begin();
    this.governor.settle();
    this.renderer.compile(scene, this.eye.camera);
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
    const own = match.own(this.player);
    if (own) this.eye.placeAim(own, match.pieces.kinds, scene.pieces);
  }

  private moveCamera(match: Match, showTime: number, dt: number): void {
    const { eye, menu, isOver, replay } = this;
    const own = match.own(this.player);
    const isPlaying = !menu.isOn && !isOver && !replay.isOn;
    eye.aim.group.visible = this.options.aimGuide && isPlaying && own !== null;
    if (menu.isOn) eye.look(menu.camera(match, showTime, this.width, this.height, dt));
    else if (own) eye.follow(own, dt);
  }

  /** What stands on the picture: points in a match, and in a replay the numbers of the pieces. */
  private drawSigns(match: Match, seconds: number): void {
    const { eye, replay, menu, isOver, width, height } = this;
    if (replay.isOn) return replay.count(eye, match);
    const robots = menu.isOn || isOver ? [] : match.standings;
    const measured = this.drill.measured(match, match.own(this.player));
    eye.effects.update(seconds, eye.camera, width, height, robots, measured);
  }

  /** The scene with the ghost in it, and with what was broken at that moment. */
  private dress(scene: SceneFrame, { damage, drill }: SessionStatus): SceneFrame {
    this.match!.damage(damage);
    return this.drill.join(scene, drill?.value ?? null);
  }

  /** Back to live play and to the camera of the match. */
  private endReplay(): void {
    this.replay.end();
    this.blender.reset();
    this.eye.cameraman.choose(this.options.camera);
  }

  private applyLevel(): void {
    this.arena.setDetail(LEVELS[this.governor.level]);
    this.applySize();
  }

  private applySize(): void {
    const { width, height, renderer } = this;
    const ratio = pixelRatio(this.governor.level, width, height, globalThis.devicePixelRatio || 1);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    this.eye.resize(width, height, ratio);
    this.drill.resize(width * ratio, height * ratio);
    this.replay.resize(width, height, ratio);
  }

  private readonly restore = (): void => this.arena.restore();
}
