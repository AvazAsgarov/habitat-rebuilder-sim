/** Puts the picture together: one lasting world, the pieces and robots of a match, one camera. */
import {
  Box3,
  NeutralToneMapping,
  Matrix4,
  Mesh,
  PCFShadowMap,
  PerspectiveCamera,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type MeshStandardMaterial,
  type WebGLRenderTarget,
} from 'three';
import type { Clip } from '../modes/clips';
import type { Mark } from '../modes/drill';
import type { Moment, SessionStatus } from '../modes/types';
import { getRobot } from '../robots/index';
import type { RobotDefinition } from '../robots/types';
import { headingOf, rotate, type Quat, type Vec3 } from '../shared/math';
import type { Track } from '../replay/track';
import type { Breakable, SceneFrame, WorldSetup } from '../sim/types';
import type { Team } from '../spec/field';
import { pieceHeight, pieceRadius, type PieceKind } from '../spec/pieces';
import { AimGuide } from './aim';
import { Cameraman } from './cameraman';
import { idlePose, MENU, NARROW_MENU, USUAL_EDGES, type CameraPose, type Subject } from './cameras';
import { ContactShadows } from './decals';
import { Effects, type Measured, type Standing } from './effects/index';
import { FrameBlender } from './frames';
import { Ghost } from './ghost';
import { IdleScene } from './idle';
import { aimOf, reachOf, type Reach } from './reach';
import { Marks } from './marks';
import { MenuHand } from './menu-hand';
import { Outline } from './outline';
import { Pieces } from './pieces';
import { LEVELS, pixelRatio, QualityGovernor, type Level } from './quality';
import { placeGear, swing, transformAt } from './robots/gearing';
import { runChain } from './robots/running';
import { RobotShelf } from './robots/shelf';
import type { Fitting, Gearing } from './robots/types';
import { Baker } from './shade/baker';
import { BEADS, CLOTH, FLOOR_SHADE, GRAIN, MAT, PARQUET, TREAD } from './shade/recipes';
import { surfaceMaterial } from './shade/surface';
import { Spot } from './spot';
import type { LookRig } from './spot/look-rig';
import { Skins, skinsOf, type Limb } from './spot/skins';
import { rimsOf } from './spot/solids';
import { supportHeight } from './support';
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
import { buildBumper } from './world/bumper';
import { buildContainers } from './world/containers';
import { buildGround } from './world/ground';
import { buildHall, type Hall } from './world/hall';
import { buildPerimeter, type Perimeter } from './world/perimeter';
import { buildSun } from './world/sun';
import { Venue } from './world/venue';
import { BEAMS } from './world/windows';

/** The robot in the menu goes on with its show this many seconds after the player let go of it. */
const ADMIRE = 3;
/** Shadow of the hall's light: how strongly things darken the ground right below them. */
const CONTACT = 0.55;
/** Milliseconds per picture that the menu can spare to draw the robots that are not on screen. */
const SPARE = 5;
/** Metres between the camera and the robot in the menu: from closer by the picture cuts it open. */
const ROBOT_AIR = 0.07;

interface RobotModel {
  readonly team: Team;
  readonly robot: RobotDefinition;
  readonly reach: Reach;
  /** Parts and wheels, in the order of SceneFrame. */
  readonly bodies: readonly Mesh[];
  readonly gears: readonly Gear[];
  readonly fittings: readonly Mounted[];
  readonly limbs: readonly Limb[];
  broken: readonly Breakable[];
}

interface Mounted {
  readonly mesh: Mesh;
  readonly fitting: Fitting;
  /** The places of its part among the bodies, and of what it runs with. */
  readonly on: number;
  readonly by?: number;
}

interface Gear {
  readonly mesh: Mesh;
  readonly gearing: Gearing;
  /** The places of the two parts among the bodies. */
  readonly on: number;
  readonly by: number;
}

const meshesOf = ({ bodies, gears, fittings }: RobotModel): Mesh[] => [
  ...bodies,
  ...[...gears, ...fittings].map(({ mesh }) => mesh),
];

/** Everything that belongs to one match. */
interface Match {
  readonly setup: WorldSetup;
  readonly pieces: Pieces;
  readonly robots: readonly RobotModel[];
  readonly player: number;
  readonly team: Team;
}

export class View implements GameView {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(45, 1, 0.05, 45);
  private readonly baker: Baker;
  private readonly hall: Hall;
  private readonly perimeter: Perimeter;
  private readonly sun = buildSun();
  /** The other people and things in the hall. */
  private readonly venue = new Venue(() => CALM?.matches ?? false);
  private readonly contacts = new ContactShadows(56);
  private readonly aim = new AimGuide();
  private readonly effects = new Effects(() => CALM?.matches ?? false);
  private readonly ghost = new Ghost();
  private readonly marks: Marks;
  private readonly spot: Spot;
  private readonly beads;
  private readonly robotMaterial: MeshStandardMaterial;
  private readonly still: Mesh[];
  private readonly governor: QualityGovernor;
  private readonly blender = new FrameBlender<readonly Mark[]>();
  private readonly shelf = new RobotShelf();
  private environment: WebGLRenderTarget;
  private match: Match | null = null;
  /** The result is on the screen: nobody aims any more, and nobody looks for a robot. */
  private isOver = false;
  /** The pictures come from the recording. */
  private isReplay = false;
  /** The camera at the spot of the scene that was opened last, and what it must not go into. */
  private closeUp: LookRig | null = null;
  private skins = new Skins();
  /** The camera goes there together with the first picture of the scene, not before. */
  private isCut = false;
  /** What the menu shows; null during a match. */
  private idle: { scene: IdleScene; options: IdleOptions } | null = null;
  private readonly cameraman: Cameraman;
  /** What the match display hides. */
  private edges = USUAL_EDGES;
  private readonly hand = new MenuHand();
  private readonly outline = new Outline(ROBOT_AIR);
  /** Time of the show in the menu, in seconds, and how fast it runs now. */
  private showTime = 0;
  private showPace = 1;
  private untouched = ADMIRE;
  private lastMs = NaN;
  private frameMs = 1000 / 60;
  private width = 1;
  private height = 1;
  private level: Level;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private options: ViewOptions,
  ) {
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    const { renderer, scene } = this;
    renderer.toneMapping = NeutralToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.setClearColor(0xdfe3e6);

    this.governor = new QualityGovernor(options.quality);
    this.level = this.governor.level;
    this.cameraman = new Cameraman(options.camera, () => CALM?.matches ?? false);

    this.baker = new Baker(renderer);
    const floorShade = this.baker.add(FLOOR_SHADE);
    const grain = this.baker.add(GRAIN);
    this.beads = this.baker.add(BEADS);
    this.perimeter = buildPerimeter();
    this.hall = buildHall({
      parquet: this.baker.add(PARQUET),
      floorShade,
      beams: this.baker.add(BEAMS),
    });
    const containers = buildContainers();
    this.still = [
      ...buildGround({
        mat: this.baker.add(MAT),
        grain,
        cloth: this.baker.add(CLOTH),
        floorShade,
      }),
      buildBumper(this.baker.add(TREAD), floorShade),
      containers,
      this.perimeter.frame,
      this.perimeter.sheets,
      ...this.hall.meshes,
    ];
    this.robotMaterial = surfaceMaterial(
      { vertexColors: true, roughness: 1, metalness: 1 },
      { perVertex: true },
    );
    scene.add(...this.still, this.sun.light, this.sun.target);
    this.marks = new Marks(floorShade);
    this.spot = new Spot(() => CALM?.matches ?? false, containers);
    scene.add(this.contacts.mesh, this.aim.group, this.effects.group);
    scene.add(this.marks.group, this.ghost.group, this.spot.group, this.venue.group);
    for (const mesh of this.still) {
      mesh.updateMatrixWorld();
      mesh.matrixAutoUpdate = false;
    }
    this.baker.draw();
    this.environment = this.hall.capture(renderer);
    this.useEnvironment();
    this.applyLevel();
    // The driver translates the programs in the background while the match is being built.
    renderer.compile(scene, this.camera);
    canvas.addEventListener('webglcontextrestored', this.restore);
  }

  load(setup: WorldSetup, players: readonly Team[]): void {
    this.idle = null;
    this.hand.meet(null);
    this.build(setup, players[0]!);
    for (const { robotId, team } of setup.robots) this.shelf.finish(robotId, team);
    this.furnish();
    this.venue.begin(setup.robots.map(({ team }) => team));
  }

  showIdle(robotId: string, options: IdleOptions = {}): void {
    this.hand.meet(robotId);
    const scene = new IdleScene(robotId);
    this.idle = { scene, options };
    this.furnish();
    this.build(scene.setup, scene.setup.robots[0]!.team);
  }

  push(scene: SceneFrame, status: SessionStatus, atMs: number): void {
    if (!this.match || this.idle) return;
    if (this.isReplay) this.endReplay();
    const { elapsed, drill } = status;
    this.venue.show(status);
    this.blender.push(this.dress(scene, status), atMs, elapsed * 1000, drill?.marks);
  }

  show(scene: SceneFrame, status: SessionStatus): void {
    if (!this.match || this.idle) return;
    this.isReplay = true;
    this.venue.show(status);
    this.blender.set(this.dress(scene, status), status.drill?.marks);
    if (!this.isCut || !this.closeUp) return;
    this.isCut = false;
    this.spot.end();
    this.cameraman.lookAt(this.closeUp, true);
  }

  lookAt(clip: Clip, decision: SceneFrame): void {
    const { match } = this;
    if (!match || this.idle) return;
    this.isReplay = true;
    const { kinds } = match.pieces;
    const picture = { aspect: this.width / this.height, covered: this.edges };
    const then = skinsOf(decision, kinds, match.robots);
    this.closeUp = this.spot.look(clip, decision, then, () => this.skins, picture);
    this.isCut = true;
  }

  lookFrom(camera: ReplayCamera): void {
    if (!this.match || this.idle) return;
    this.isReplay = true;
    this.isCut = false;
    const isFree = (point: Vec3): boolean => this.skins.isFree(point);
    if (camera !== 'spot') this.cameraman.choose(camera, isFree);
    else if (this.closeUp) this.cameraman.lookAt(this.closeUp, false, isFree);
  }

  walk(walk: SpotWalk): void {
    this.cameraman.walk(walk);
  }

  mark(clip: Clip | null): void {
    const { match } = this;
    if (!match || !this.isReplay) return;
    this.spot.mark(clip, this.pictureOf(match));
  }

  forget(): void {
    this.effects.forget();
  }

  setGhost(track: Track | null): void {
    if (this.match && !this.idle) this.ghost.begin(track, this.match.team, this.shelf);
  }

  celebrate(moments: readonly Moment[]): void {
    if (!this.match || this.idle) return;
    this.effects.show(moments);
    this.venue.celebrate(moments);
  }

  coverMatch(edges: Edges): void {
    this.edges = edges;
  }

  goRound(tree: Vec3 | null, covered: Covered): void {
    if (!this.match || this.idle) return;
    if (!this.isOver) this.venue.cheer(0.8);
    this.isOver = true;
    this.aim.group.visible = false;
    this.ghost.leave();
    this.cameraman.goRound(tree, covered);
  }

  pause(paused: boolean): void {
    this.effects.pause(paused);
    this.venue.pause(paused);
  }

  turn(right: number, down: number): void {
    this.untouched = 0;
    const holder = this.idle ? this.hand : this.cameraman;
    holder.turn(right / this.height, down / this.height);
  }

  zoom(factor: number, x: number, y: number): void {
    this.untouched = 0;
    if (!this.idle) return this.cameraman.zoom(factor);
    const at = [(2 * x) / this.width - 1, 1 - (2 * y) / this.height] as const;
    this.hand.zoom(factor, at, this.width / this.height);
  }

  letGo(): boolean {
    if (!this.idle) return this.cameraman.letGo();
    this.hand.letGo();
    return false;
  }

  get isFree(): boolean {
    return this.cameraman.isFree;
  }

  setOptions(options: ViewOptions): void {
    const before = this.options;
    this.options = options;
    this.governor.set(options.quality);
    if (this.level !== this.governor.level) this.applyLevel();
    if (before.hall !== options.hall) this.furnish();
    if (before.camera !== options.camera) this.cameraman.choose(options.camera);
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

    const { idle } = this;
    const dt = Math.min(passed / 1000, 0.1);
    const idleSeconds = this.runShow(dt);
    if (idle) this.blender.set(idle.scene.frame(idleSeconds));
    const moved = this.blender.sample(nowMs);
    const { match } = this;
    const ready = match !== null && this.blender.ready;
    if (match && ready && moved) this.placeMatch(match);
    if (match) {
      match.pieces.meshes.forEach((mesh) => (mesh.visible = ready));
      for (const model of match.robots) {
        for (const mesh of meshesOf(model)) mesh.visible = ready;
        for (const { mesh, fitting } of model.fittings) {
          const { breaks, isBroken } = fitting;
          if (breaks) mesh.visible &&= isBroken === model.broken.includes(breaks);
        }
      }
    }
    if (match && ready && this.isReplay) {
      if (moved) this.skins = skinsOf(this.pictureOf(match), match.pieces.kinds, match.robots);
      this.spot.update(dt);
    }
    this.moveCamera(idleSeconds, dt);
    // A replay that stands still is a frozen moment for everybody.
    if (!this.isReplay) this.venue.update(dt, this.subject()?.robot ?? null);
    else if (moved) this.venue.update(dt, null);
    this.drawDrill(dt);
    this.drawSigns(passed / 1000);
    const isRehearsal = ready && !this.isReplay && this.spot.rehearse();
    this.renderer.render(this.scene, this.camera);
    if (this.isReplay || isRehearsal) this.spot.draw(this.renderer, this.scene, this.camera);
    if (isRehearsal) this.spot.end();
    // The menu gets everything ready. In a match only the hall can be missing: after another quality.
    const isBusy = idle && match && !this.shelf.work(SPARE, match.team);
    const hasTime = idle ? !isBusy : !this.venue.isReady;
    if (!hasTime || !this.venue.work(SPARE)) return;
    // The driver translates the programs of the new part while the menu is open.
    this.renderer.compile(this.venue.group, this.camera, this.scene);
  }

  stats(): ViewStats {
    const { calls, triangles } = this.renderer.info.render;
    return {
      fps: 1000 / this.frameMs,
      quality: this.level,
      drawCalls: calls,
      triangles,
    };
  }

  dispose(): void {
    this.canvas.removeEventListener('webglcontextrestored', this.restore);
    this.unload();
    this.shelf.dispose();
    for (const mesh of this.still) {
      mesh.geometry.dispose();
      for (const material of [mesh.material].flat()) material.dispose();
      if ('isInstancedMesh' in mesh) (mesh as unknown as { dispose(): void }).dispose();
    }
    this.robotMaterial.dispose();
    this.contacts.dispose();
    this.aim.dispose();
    this.effects.dispose();
    this.marks.dispose();
    this.ghost.dispose();
    this.spot.dispose();
    this.venue.dispose();
    this.baker.dispose();
    this.environment.dispose();
    this.sun.light.dispose();
    this.renderer.dispose();
  }

  private build(setup: WorldSetup, player: Team): void {
    const robots = setup.robots.map(({ robotId, team }): RobotModel => {
      const robot = getRobot(robotId);
      const look = this.shelf.get(robotId, team);
      const meshOf = (geometry: BufferGeometry | undefined, name: string): Mesh => {
        if (!geometry) throw new Error(`${robotId}: nothing to draw for ${name}`);
        const mesh = new Mesh(geometry, this.robotMaterial);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        return mesh;
      };
      const bodies = [
        ...robot.parts.map(({ id }) => meshOf(look.parts[id], id)),
        ...robot.wheels.map(({ id }) => meshOf(look.wheels[id], id)),
      ];
      const names = [...robot.parts, ...robot.wheels].map(({ id }) => id);
      const partAt = (name: string): number => names.indexOf(name);
      const gears = Object.entries(look.gearing).map(([id, gearing]) => ({
        mesh: meshOf(look.gears[id], id),
        gearing,
        on: partAt(gearing.on),
        by: partAt(gearing.by),
      }));
      const fittings = Object.entries(look.fitting).map(([id, fitting]) => ({
        mesh: meshOf(look.fittings[id], id),
        fitting,
        on: partAt(fitting.on),
        ...(fitting.run && { by: partAt(fitting.run.by) }),
      }));
      const limbs = [
        ...bodies.map(({ geometry }, on) => ({ box: boxAround(geometry), on })),
        ...fittings.map(({ mesh, on }) => ({ box: boxAround(mesh.geometry), on })),
      ];
      return { team, robot, reach: reachOf(robot), bodies, gears, fittings, limbs, broken: [] };
    });
    const kinds = setup.pieces.map((piece) => piece.kind);
    const pieces = this.unload(kinds) ?? new Pieces(kinds, this.beads, this.options.pieceLook);
    this.scene.add(...pieces.meshes, ...robots.flatMap(meshesOf));
    const index = setup.robots.findIndex((robot) => robot.team === player);
    this.match = { setup, pieces, robots, team: player, player: Math.max(0, index) };
    this.isOver = this.isReplay = this.isCut = false;
    this.closeUp = null;
    this.venue.show(null);
    this.spot.begin({ setup, pieces, robots: robots.map(meshesOf) });
    this.blender.reset();
    this.marks.clear();
    this.ghost.begin(null, player, this.shelf);
    this.effects.reset(player);
    this.cameraman.begin();
    this.governor.settle();
    this.renderer.compile(this.scene, this.camera);
  }

  /** Clears the match on screen. Returns its pieces when the next one has the same kinds. */
  private unload(next: readonly PieceKind[] = []): Pieces | null {
    const { match } = this;
    if (!match) return null;
    const { pieces, robots } = match;
    this.match = null;
    this.scene.remove(...pieces.meshes, ...robots.flatMap(meshesOf));
    if (pieces.kinds.length === next.length && pieces.kinds.every((kind, i) => kind === next[i])) {
      return pieces;
    }
    pieces.dispose();
    return null;
  }

  private placeMatch({ pieces, robots, player }: Match): void {
    const poses = this.blender.pieces;
    pieces.place(poses);
    robots.forEach(({ bodies, gears, fittings }, r) => {
      const values = this.blender.robot(r);
      const put = (mesh: Mesh): void => {
        mesh.matrix.compose(place, turn, ONE);
        mesh.matrixWorldNeedsUpdate = true;
      };
      bodies.forEach((body, i) => {
        place.fromArray(values, i * 7);
        turn.fromArray(values, i * 7 + 3);
        put(body);
      });
      for (const { mesh, gearing, on, by } of gears) {
        const at = placeGear(gearing, transformAt(values, on), transformAt(values, by));
        place.fromArray(at.position);
        turn.fromArray(at.rotation);
        put(mesh);
      }
      for (const { mesh, fitting, on, by } of fittings) {
        if (fitting.run) {
          const [from, to] = [transformAt(values, on), transformAt(values, by!)];
          runChain(mesh, fitting.run, swing(from.rotation, to.rotation));
        }
        place.fromArray(values, on * 7);
        turn.fromArray(values, on * 7 + 3);
        put(mesh);
      }
    });
    this.sun.light.shadow.needsUpdate = true;
    this.placeContacts(pieces.kinds, poses, robots);
    this.placeAim(pieces.kinds, poses, robots[player]);
  }

  private placeContacts(
    kinds: readonly PieceKind[],
    poses: Float32Array,
    robots: readonly RobotModel[],
  ): void {
    const { contacts } = this;
    contacts.begin();
    robots.forEach(({ robot }, r) => {
      const values = this.blender.robot(r);
      const base = robotFrame(robot, values);
      const heading = headingOf(base.rotation);
      const deck = robot.parts[0]!.colliders[0];
      const size: Vec3 = deck?.shape.type === 'box' ? deck.shape.size : [0.3, 0, 0.3];
      const [x, , z] = rotate(base.rotation, deck?.at ?? [0, 0, 0]);
      const rise = Math.max(0, base.position[1]);
      contacts.add({
        x: base.position[0] + x,
        y: 0,
        z: base.position[2] + z,
        halfX: size[0] / 2 - 0.05,
        halfZ: size[2] / 2 - 0.04,
        heading,
        blur: 0.15 + rise,
        strength: CONTACT * (1 - rise * 3),
        round: false,
      });
      robot.wheels.forEach((wheel, w) => {
        const o = (robot.parts.length + w) * 7;
        const gap = values[o + 1]! - wheel.radius;
        contacts.add({
          x: values[o]!,
          y: 0,
          z: values[o + 2]!,
          halfX: 0.006,
          halfZ: wheel.width / 2 - 0.002,
          heading,
          blur: 0.034,
          strength: 0.75 * (1 - gap / 0.03),
          round: false,
        });
      });
    });
    kinds.forEach((kind, i) => {
      const o = i * 7;
      const half = pieceHeight(kind) / 2;
      const [x, y, z] = [poses[o]!, poses[o + 1]!, poses[o + 2]!];
      const upright = Math.abs(rotate(quatAt(poses, o + 3), UP_AXIS)[1]);
      // A piece on its side touches along a line; its lowest point is one radius below its middle.
      const reach = upright > 0.7 ? half : pieceRadius(kind) * 0.8;
      const ground = supportHeight(x, z, y - reach, kinds, poses, i);
      const gap = Math.max(0, y - reach - ground);
      contacts.add({
        x,
        y: ground,
        z,
        halfX: pieceRadius(kind) - 0.002,
        halfZ: pieceRadius(kind) - 0.002,
        heading: 0,
        blur: 0.013 + gap * 0.5,
        strength: CONTACT * Math.max(0, 1 - gap / 0.12),
        round: true,
      });
    });
    contacts.end();
  }

  private placeAim(
    kinds: readonly PieceKind[],
    poses: Float32Array,
    model: RobotModel | undefined,
  ): void {
    const isPlaying = !this.idle && !this.isOver && !this.isReplay;
    this.aim.group.visible = this.options.aimGuide && isPlaying && model !== undefined;
    if (!model) return;
    const base = robotFrame(model.robot, this.blender.robot(this.match!.player));
    this.aim.place(aimOf(model.reach, base, this.toolPoint(model), kinds, poses));
  }

  /** The marks on the field and the ghost. */
  private drawDrill(seconds: number): void {
    const { blender, match } = this;
    this.camera.updateMatrixWorld();
    this.marks.update(blender.note ?? NO_MARKS, this.camera, seconds);
    const own = match?.robots[match.player];
    const pose = blender.robot(match?.robots.length ?? 0);
    if (!match || !own || pose.length === 0) return;
    const { position } = robotFrame(own.robot, blender.robot(match.player));
    this.ghost.update(pose, position, this.toolPoint(own), seconds);
  }

  /** The rules on the field, and what their numbers must not cover: pieces close by and the hand. */
  private measured(): Measured {
    const { match, blender } = this;
    const { rooms } = this.marks;
    const own = match?.robots[match.player];
    const place = rooms[0]?.to;
    if (!match || !own || !place) return { rooms: [], keepClear: [] };
    const { pieces: poses } = blender;
    const near = match.pieces.kinds.flatMap((kind, i) => {
      const at: Vec3 = [poses[i * 7]!, poses[i * 7 + 1]!, poses[i * 7 + 2]!];
      if (Math.hypot(at[0] - place[0], at[2] - place[2]) > NEAR) return [];
      return [cornersAround(at, pieceRadius(kind), pieceHeight(kind) / 2)];
    });
    return { rooms, keepClear: [...near, cornersAround(this.toolPoint(own), HAND, HAND)] };
  }

  private toolPoint({ robot }: RobotModel): Vec3 {
    const { part, toolPoint } = robot.gripper;
    const values = this.blender.robot(this.match!.player);
    const o = robot.parts.findIndex((candidate) => candidate.id === part) * 7;
    const [x, y, z] = rotate(quatAt(values, o + 3), toolPoint);
    return [values[o]! + x, values[o + 1]! + y, values[o + 2]! + z];
  }

  private subject(): Subject | null {
    const { match } = this;
    const model = match?.robots[match.player];
    if (!match || !model || !this.blender.ready) return null;
    const base = robotFrame(model.robot, this.blender.robot(match.player));
    return {
      team: match.team,
      robot: base.position,
      heading: headingOf(base.rotation),
      tool: this.toolPoint(model),
      aspect: this.width / this.height,
      covered: this.edges,
    };
  }

  /** The show in the menu slows down and waits while the player looks at the robot from close by. */
  private runShow(dt: number): number {
    if (!this.idle || (this.idle.options.calm ?? CALM?.matches)) return 0;
    this.untouched += dt;
    const pace = this.untouched < ADMIRE || this.hand.isNear ? 0 : 1;
    this.showPace += (pace - this.showPace) * Math.min(1, dt * 5);
    this.showTime += dt * this.showPace;
    return this.showTime;
  }

  /** What stands on the picture: points in a match, and in a replay the numbers of the pieces. */
  private drawSigns(seconds: number): void {
    const { camera, width, height, effects, blender } = this;
    if (!this.isReplay) {
      // Not cut short: after a hidden tab the effects have to know how long nobody was looking.
      effects.update(seconds, camera, width, height, this.standings(), this.measured());
      return;
    }
    const { counted, holder, power } = this.spot;
    const { kinds } = this.match!.pieces;
    const pieces = counted.map((i) => {
      const place = transformAt(blender.pieces, i);
      return { at: place.position, rims: rimsOf(kinds[i]!, place) };
    });
    const robot = holder === null ? null : transformAt(blender.robot(holder), 0).position;
    effects.count(pieces, robot, this.edges, camera, width, height, power);
  }

  /** The scene with the ghost in it, and with what was broken at that moment. */
  private dress(scene: SceneFrame, { damage, drill }: SessionStatus): SceneFrame {
    for (const model of this.match!.robots) model.broken = damage?.[model.team]?.broken ?? [];
    // The ghost goes the same way to the screen as the robots, so that both show the same moment.
    const ghost = this.ghost.poseAt(drill?.value ?? null);
    return ghost ? { ...scene, robots: [...scene.robots, ghost] } : scene;
  }

  /** The picture of now, without the ghost. */
  private pictureOf({ robots }: Match): SceneFrame {
    const { blender } = this;
    return { pieces: blender.pieces, robots: robots.map((_, i) => blender.robot(i)) };
  }

  /** Back to live play and to the camera of the match. */
  private endReplay(): void {
    this.isReplay = this.isCut = false;
    this.closeUp = null;
    this.spot.end();
    this.blender.reset();
    this.cameraman.choose(this.options.camera);
  }

  private standings(): readonly Standing[] {
    const { match } = this;
    if (!match || this.idle || this.isOver || !this.blender.ready) return [];
    return match.robots.map(({ team, robot }, i) => ({
      team,
      at: robotFrame(robot, this.blender.robot(i)).position,
    }));
  }

  private moveCamera(idleSeconds: number, dt: number): void {
    let pose: CameraPose;
    if (this.idle) {
      const usual = this.width > NARROW_MENU.width ? MENU : NARROW_MENU;
      const { covered = usual } = this.idle.options;
      const menu = idlePose(idleSeconds, this.width / this.height, covered);
      this.wrap(this.idle.scene);
      pose = this.hand.update(menu, dt, this.outline);
    } else {
      const subject = this.subject();
      if (!subject) return;
      pose = this.cameraman.update(subject, dt);
    }
    this.aimCamera(pose);
  }

  /** The outline of the robot in the menu and of what it carries, as they are drawn now. */
  private wrap({ carried }: IdleScene): void {
    const { match, outline, blender } = this;
    outline.clear();
    if (!match || !blender.ready) return;
    for (const { geometry, matrix } of match.robots.flatMap(meshesOf)) {
      outline.addBox(boxAround(geometry), matrix);
    }
    for (const i of carried) {
      place.fromArray(blender.pieces, i * 7);
      turn.fromArray(blender.pieces, i * 7 + 3);
      outline.addBox(PIECE_BOXES[match.pieces.kinds[i]!], frame.compose(place, turn, ONE));
    }
  }

  private aimCamera(pose: CameraPose): void {
    const { camera } = this;
    camera.position.set(...pose.position);
    look.lookAt(camera.position, front.set(...pose.target), above.set(...pose.up));
    camera.quaternion.setFromRotationMatrix(look);
    camera.fov = (pose.fov * 180) / Math.PI;
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8]! -= pose.shift[0];
    camera.projectionMatrix.elements[9]! -= pose.shift[1];
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  private applyLevel(): void {
    this.level = this.governor.level;
    const { shadowMap, anisotropy } = LEVELS[this.level];
    const { shadow } = this.sun.light;
    if (shadow.mapSize.x !== shadowMap) {
      shadow.mapSize.set(shadowMap, shadowMap);
      shadow.map?.dispose();
      shadow.map = null;
      shadow.needsUpdate = true;
    }
    this.baker.setAnisotropy(anisotropy);
    this.furnish();
    this.applySize();
  }

  private furnish(): void {
    const { hall = 'quiet' } = this.options;
    this.venue.choose(this.idle ? 'quiet' : hall, this.governor.hall);
  }

  private applySize(): void {
    const ratio = pixelRatio(this.level, this.width, this.height, globalThis.devicePixelRatio || 1);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.aim.resize(this.width * ratio, this.height * ratio);
    this.marks.resize(this.width * ratio, this.height * ratio);
    this.spot.resize(this.width, this.height, ratio);
  }

  private useEnvironment(): void {
    this.scene.environment = this.environment.texture;
    this.scene.environmentIntensity = 1;
    this.perimeter.setEnvironment(this.environment.texture);
  }

  /** The graphics card forgot everything that was drawn on it, not what was sent to it. */
  private readonly restore = (): void => {
    this.baker.draw();
    this.environment = this.hall.capture(this.renderer);
    this.useEnvironment();
    this.sun.light.shadow.needsUpdate = true;
  };
}

const CALM = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const UP_AXIS: Vec3 = [0, 1, 0];
const ONE = new Vector3(1, 1, 1);
const NO_MARKS: readonly Mark[] = [];
/** Half the size of the fingers around the point where they hold a piece. */
const HAND = 0.05;
/** Pieces farther from a rule than this are in another container or on the mat. */
const NEAR = 0.35;
const place = new Vector3();
const turn = new Quaternion();
const front = new Vector3();
const above = new Vector3();
const look = new Matrix4();
const frame = new Matrix4();

const boxAround = (geometry: BufferGeometry): Box3 => {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  return geometry.boundingBox!;
};

const boxOf = (kind: PieceKind): Box3 => {
  const [r, h] = [pieceRadius(kind), pieceHeight(kind) / 2];
  return new Box3(new Vector3(-r, -h, -r), new Vector3(r, h, r));
};
const PIECE_BOXES = { block: boxOf('block'), cone: boxOf('cone') } as const;

const quatAt = (values: Float32Array, o: number): Quat => [
  values[o]!,
  values[o + 1]!,
  values[o + 2]!,
  values[o + 3]!,
];

/** The robot's own frame, found from its first part. */
function robotFrame(
  robot: RobotDefinition,
  values: Float32Array,
): { position: Vec3; rotation: Quat } {
  const rotation = quatAt(values, 3);
  const [x, y, z] = rotate(rotation, robot.parts[0]!.at);
  return { position: [values[0]! - x, values[1]! - y, values[2]! - z], rotation };
}

/** Corners of an upright box around a middle, for things that nothing on the screen may cover. */
const cornersAround = ([x, y, z]: Vec3, halfWidth: number, halfHeight: number): Vec3[] =>
  [-1, 1].flatMap((a) =>
    [-1, 1].flatMap((b) =>
      [-1, 1].map((c): Vec3 => [x + a * halfWidth, y + b * halfHeight, z + c * halfWidth]),
    ),
  );
