/** Puts the picture together: one lasting world, the pieces and robots of a match, one camera. */
import {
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
import type { Moment, SessionStatus } from '../modes/types';
import type { CameraMode } from '../progress/types';
import { getRobot } from '../robots/index';
import type { RobotDefinition } from '../robots/types';
import { headingOf, rotate, type Quat, type Vec3 } from '../shared/math';
import type { SceneFrame, WorldSetup } from '../sim/types';
import type { Team } from '../spec/field';
import { pieceHeight, pieceRadius, type PieceKind } from '../spec/pieces';
import { AimGuide } from './aim';
import {
  createRig,
  FreeRig,
  idlePose,
  MENU,
  NARROW_MENU,
  MenuHand,
  type CameraPose,
  type Rig,
  type Subject,
} from './cameras';
import { ContactShadows } from './decals';
import { Effects, type Standing } from './effects/index';
import { FrameBlender } from './frames';
import { IdleScene } from './idle';
import { aimOf, reachOf, type Reach } from './landing';
import { between, easeInOut, secondsBetween } from './orbit';
import { Pieces } from './pieces';
import { LEVELS, pixelRatio, QualityGovernor, type Level } from './quality';
import { placeGear, transformAt } from './robots/gearing';
import { RobotShelf } from './robots/shelf';
import type { Gearing } from './robots/types';
import { Baker } from './shade/baker';
import { BEADS, CLOTH, FLOOR_SHADE, GRAIN, MAT, PARQUET, TREAD } from './shade/recipes';
import { surfaceMaterial } from './shade/surface';
import { supportHeight } from './support';
import type { GameView, IdleOptions, ViewOptions, ViewStats } from './types';
import { buildBumper } from './world/bumper';
import { buildContainers } from './world/containers';
import { buildGround } from './world/ground';
import { buildHall, type Hall } from './world/hall';
import { buildPerimeter, type Perimeter } from './world/perimeter';
import { buildSun } from './world/sun';

/** The robot in the menu goes on with its show this many seconds after the player let go of it. */
const ADMIRE = 3;
/** Shadow of the hall's light: how strongly things darken the ground right below them. */
const CONTACT = 0.55;
/** Milliseconds per picture that the menu can spare to draw the robots that are not on screen. */
const SPARE = 5;

interface RobotModel {
  readonly team: Team;
  readonly robot: RobotDefinition;
  readonly reach: Reach;
  /** Parts and wheels, in the order of SceneFrame. */
  readonly bodies: readonly Mesh[];
  readonly gears: readonly Gear[];
}

interface Gear {
  readonly mesh: Mesh;
  readonly gearing: Gearing;
  /** The places of the two parts among the bodies. */
  readonly on: number;
  readonly by: number;
}

const meshesOf = ({ bodies, gears }: RobotModel): Mesh[] => [
  ...bodies,
  ...gears.map(({ mesh }) => mesh),
];

/** Everything that belongs to one match. */
interface Match {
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
  private readonly contacts = new ContactShadows(56);
  private readonly aim = new AimGuide();
  private readonly effects = new Effects(() => CALM?.matches ?? false);
  private readonly beads;
  private readonly robotMaterial: MeshStandardMaterial;
  private readonly still: Mesh[];
  private readonly governor: QualityGovernor;
  private readonly blender = new FrameBlender();
  private readonly shelf = new RobotShelf();
  private environment: WebGLRenderTarget;
  private match: Match | null = null;
  /** What the menu shows; null during a match. */
  private idle: { scene: IdleScene; options: IdleOptions } | null = null;
  private rig: Rig;
  private rigMode: CameraMode;
  /** A new camera begins at its goal; the way there is not its business. */
  private rigIsNew = true;
  private shown: CameraPose | null = null;
  /** The way from the camera before to this one. */
  private glide: { from: CameraPose; age: number; seconds: number | null } | null = null;
  private readonly hand = new MenuHand();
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
    this.rigMode = options.camera;
    this.rig = createRig(options.camera);

    this.baker = new Baker(renderer);
    const floorShade = this.baker.add(FLOOR_SHADE);
    const grain = this.baker.add(GRAIN);
    this.beads = this.baker.add(BEADS);
    this.perimeter = buildPerimeter();
    this.hall = buildHall({ parquet: this.baker.add(PARQUET), floorShade });
    this.still = [
      ...buildGround({
        mat: this.baker.add(MAT),
        grain,
        cloth: this.baker.add(CLOTH),
        floorShade,
      }),
      buildBumper(this.baker.add(TREAD), floorShade),
      buildContainers(),
      this.perimeter.frame,
      this.perimeter.sheets,
      ...this.hall.meshes,
    ];
    this.robotMaterial = surfaceMaterial(
      { vertexColors: true, roughness: 1, metalness: 1 },
      { perVertex: true },
    );
    scene.add(...this.still, this.sun.light, this.sun.target);
    scene.add(this.contacts.mesh, this.aim.group, this.effects.group);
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

  load(setup: WorldSetup, player: Team): void {
    this.idle = null;
    this.build(setup, player);
    for (const { robotId, team } of setup.robots) this.shelf.finish(robotId, team);
    this.rig = createRig(this.options.camera);
    this.rigMode = this.options.camera;
    this.rigIsNew = true;
  }

  showIdle(robotId: string, options: IdleOptions = {}): void {
    const scene = new IdleScene(robotId);
    this.idle = { scene, options };
    this.build(scene.setup, scene.setup.robots[0]!.team);
  }

  push(scene: SceneFrame, { elapsed }: SessionStatus, atMs: number): void {
    if (this.match && !this.idle) this.blender.push(scene, atMs, elapsed * 1000);
  }

  celebrate(moments: readonly Moment[]): void {
    if (this.match && !this.idle) this.effects.show(moments);
  }

  pause(paused: boolean): void {
    this.effects.pause(paused);
  }

  turn(right: number, down: number): void {
    this.untouched = 0;
    this.holder()?.turn(right / this.height, down / this.height);
  }

  zoom(factor: number, x: number, y: number): void {
    this.untouched = 0;
    const at = [(2 * x) / this.width - 1, 1 - (2 * y) / this.height] as const;
    this.holder()?.zoom(factor, at, this.width / this.height);
  }

  letGo(): void {
    this.hand.letGo();
  }

  setOptions(options: ViewOptions): void {
    const before = this.options;
    this.options = options;
    this.governor.set(options.quality);
    if (this.level !== this.governor.level) this.applyLevel();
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
      for (const mesh of match.robots.flatMap(meshesOf)) mesh.visible = ready;
    }
    this.moveCamera(idleSeconds, dt);
    // Not `dt`: after a hidden tab the effects have to know how long nobody was looking.
    this.effects.update(passed / 1000, this.camera, this.width, this.height, this.standings());
    this.renderer.render(this.scene, this.camera);
    if (idle && match) this.shelf.work(SPARE, match.team);
  }

  stats(): ViewStats {
    const { calls, triangles } = this.renderer.info.render;
    return { fps: 1000 / this.frameMs, quality: this.level, drawCalls: calls, triangles };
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
      const partAt = (name: string): number => robot.parts.findIndex(({ id }) => id === name);
      const gears = Object.entries(look.gearing).map(([id, gearing]) => ({
        mesh: meshOf(look.gears[id], id),
        gearing,
        on: partAt(gearing.on),
        by: partAt(gearing.by),
      }));
      return { team, robot, reach: reachOf(robot), bodies, gears };
    });
    const kinds = setup.pieces.map((piece) => piece.kind);
    const pieces = this.unload(kinds) ?? new Pieces(kinds, this.beads, this.options.pieceLook);
    this.scene.add(...pieces.meshes, ...robots.flatMap(meshesOf));
    const index = setup.robots.findIndex((robot) => robot.team === player);
    this.match = { pieces, robots, team: player, player: Math.max(0, index) };
    this.blender.reset();
    this.effects.reset(player);
    this.shown = null;
    this.glide = null;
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
    robots.forEach(({ bodies, gears }, r) => {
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
    this.aim.group.visible = this.options.aimGuide && !this.idle && model !== undefined;
    if (!model) return;
    const base = robotFrame(model.robot, this.blender.robot(this.match!.player));
    this.aim.place(aimOf(model.reach, base, this.toolPoint(model), kinds, poses));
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
    };
  }

  /** Who holds the camera: the player's hand in the menu, or the free camera in a match. */
  private holder(): MenuHand | FreeRig | null {
    if (this.idle) return this.hand;
    this.chooseRig();
    return this.rig instanceof FreeRig ? this.rig : null;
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

  /** Takes the camera that the player chose, and remembers from where the picture has to come. */
  private chooseRig(): void {
    if (this.rigMode === this.options.camera) return;
    this.rigMode = this.options.camera;
    this.rig = createRig(this.rigMode, this.shown);
    this.rigIsNew = true;
    // The free camera goes on from here by itself.
    const cut = !this.shown || this.rigMode === 'free' || CALM?.matches;
    this.glide = cut ? null : { from: this.shown!, age: 0, seconds: null };
  }

  private standings(): readonly Standing[] {
    const { match } = this;
    if (!match || this.idle || !this.blender.ready) return [];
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
      pose = this.hand.update(idlePose(idleSeconds, this.width / this.height, covered), dt);
    } else {
      const subject = this.subject();
      if (!subject) return;
      this.chooseRig();
      pose = this.rig.update(subject, this.rigIsNew ? Infinity : dt);
      this.rigIsNew = false;
    }
    this.aimCamera(this.onTheWay(pose, dt));
  }

  private onTheWay(goal: CameraPose, dt: number): CameraPose {
    const { glide } = this;
    if (!glide) return goal;
    glide.seconds ??= secondsBetween(glide.from, goal);
    glide.age += dt;
    if (glide.age < glide.seconds) {
      return between(glide.from, goal, easeInOut(glide.age / glide.seconds));
    }
    this.glide = null;
    return goal;
  }

  private aimCamera(pose: CameraPose): void {
    const { camera } = this;
    this.shown = pose;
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
    this.applySize();
  }

  private applySize(): void {
    const ratio = pixelRatio(this.level, this.width, this.height, globalThis.devicePixelRatio || 1);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.aim.resize(this.width * ratio, this.height * ratio);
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
const place = new Vector3();
const turn = new Quaternion();
const front = new Vector3();
const above = new Vector3();
const look = new Matrix4();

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
