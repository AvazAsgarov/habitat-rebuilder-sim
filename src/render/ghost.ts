/**
 * The own best run as a robot of frosted glass. It is drawn in two steps: first only how far away it
 * is, and then its nearest faces, so that nobody sees the screws inside of it. It throws no shadow.
 * Where it would stand between the eye and the player's own robot it has a hole.
 */
import { Group, Mesh, PlaneGeometry, ShaderMaterial, Vector4, type BufferGeometry } from 'three';
import { unpackTrack, type Run, type Track } from '../replay';
import { getRobot } from '../robots';
import type { RobotDefinition } from '../robots/types';
import { clamp, type Transform, type Vec3 } from '../shared/math';
import { transformAt } from '../sim/frame';
import type { Team } from '../spec/field';
import { placeGear } from './robots/gearing';
import type { RobotShelf } from './robots/shelf';
import type { Gearing } from './robots/types';

/** Seconds in which it appears, and in which it leaves after its finish. */
const FADE = 0.5;
/** It waits on the start line paler than it drives. */
const WAITING = 0.6;
/** Balls around the middle of the own robot and around its hand that the ghost never covers. */
const ROBOT_BALL = { up: 0.13, radius: 0.25 } as const;
const HAND_BALL = 0.13;

interface Body {
  readonly meshes: readonly [Mesh, Mesh];
  /** Its place in the numbers of the run, or how it turns between two others. */
  readonly at: number | { readonly gearing: Gearing; readonly on: number; readonly by: number };
}

export class Ghost {
  readonly group = new Group();
  private readonly robot = new Group();
  private readonly uniforms = {
    strength: { value: 0 },
    clear: { value: [new Vector4(), new Vector4()] },
  };
  /** Without a hole: all that it hides is the rest of the ghost, and this way it is much faster. */
  private readonly depth = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: 'void main() {}',
    transparent: true,
    colorWrite: false,
  });
  private readonly glass = new ShaderMaterial({
    uniforms: this.uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
  });
  private run: Run | null = null;
  private bodies: readonly Body[] = [];
  private seconds = 0;
  private isDriving = false;
  private isLeaving = false;

  constructor() {
    this.group.add(this.robot, unseen(this.depth), unseen(this.glass));
  }

  /** Null, or a track that nobody can read, takes the ghost away. */
  begin(track: Track | null, team: Team, shelf: RobotShelf): void {
    this.robot.clear();
    this.bodies = [];
    this.seconds = 0;
    this.isDriving = this.isLeaving = false;
    this.uniforms.strength.value = 0;
    this.run = unpackTrack(track, team);
    if (!this.run) return;
    this.bodies = this.build(getRobot(track!.robotId), team, shelf);
    this.robot.add(...this.bodies.flatMap(({ meshes }) => meshes));
  }

  /**
   * Its place when the drill has this value, in the layout of one entry of SceneFrame.robots, or
   * null without a ghost. Without a value it stands where it was last: at first on the start line.
   */
  poseAt(value: number | null): Float32Array | null {
    if (value !== null) {
      this.seconds = value;
      this.isDriving = true;
    }
    return this.run && this.run.poseAt(this.seconds);
  }

  /** The match is over, and the picture belongs to the result. */
  leave(): void {
    this.isLeaving = true;
  }

  /** `own` is the player's robot, `hand` the point between its fingers. */
  update(pose: Float32Array, own: Vec3, hand: Vec3, seconds: number): void {
    const { run, uniforms } = this;
    if (!run) return;
    const isHome = this.isLeaving || this.seconds >= run.seconds;
    const goal = isHome ? 0 : this.isDriving ? 1 : WAITING;
    const { strength, clear } = uniforms;
    const way = goal - strength.value;
    strength.value += clamp(way, -seconds / FADE, seconds / FADE);
    this.robot.visible = strength.value > 0;
    if (!this.robot.visible) return;
    clear.value[0]!.set(own[0], own[1] + ROBOT_BALL.up, own[2], ROBOT_BALL.radius);
    clear.value[1]!.set(...hand, HAND_BALL);
    for (const { meshes, at } of this.bodies) {
      const { position, rotation } =
        typeof at === 'number' ? transformAt(pose, at) : turned(pose, at);
      for (const mesh of meshes) {
        mesh.position.set(...position);
        mesh.quaternion.set(...rotation);
      }
    }
  }

  dispose(): void {
    this.depth.dispose();
    this.glass.dispose();
  }

  private build(robot: RobotDefinition, team: Team, shelf: RobotShelf): Body[] {
    const look = shelf.get(robot.id, team);
    const partAt = (name: string): number => robot.parts.findIndex(({ id }) => id === name);
    const body = (geometry: BufferGeometry, at: Body['at']): Body => {
      const make = (material: ShaderMaterial, renderOrder: number): Mesh => {
        const mesh = new Mesh(geometry, material);
        mesh.renderOrder = renderOrder;
        return mesh;
      };
      return { meshes: [make(this.depth, 32), make(this.glass, 33)], at };
    };
    return [
      ...robot.parts.map(({ id }, i) => body(look.parts[id]!, i)),
      ...robot.wheels.map(({ id }, i) => body(look.wheels[id]!, robot.parts.length + i)),
      ...Object.entries(look.gearing).map(([id, gearing]) =>
        body(look.gears[id]!, { gearing, on: partAt(gearing.on), by: partAt(gearing.by) }),
      ),
      // A best run is one in which nothing broke.
      ...Object.entries(look.fitting)
        .filter(([, { isBroken }]) => !isBroken)
        .map(([id, { on }]) => body(look.fittings[id]!, partAt(on))),
    ];
  }
}

/**
 * Has a material drawn once, with nothing to see. That happens in the menu, and so the first picture
 * of a drill need not wait for the graphics card.
 */
function unseen(material: ShaderMaterial): Mesh {
  const mesh = new Mesh(new PlaneGeometry(0, 0), material);
  mesh.frustumCulled = false;
  mesh.onAfterRender = () => (mesh.visible = false);
  return mesh;
}

const turned = (pose: Float32Array, { gearing, on, by }: Exclude<Body['at'], number>): Transform =>
  placeGear(gearing, transformAt(pose, on), transformAt(pose, by));

const VERTEX = /* glsl */ `
  varying vec3 vWorld;
  varying vec3 vNormalWorld;
  void main() {
    vec4 world = modelMatrix * vec4( position, 1.0 );
    vWorld = world.xyz;
    vNormalWorld = mat3( modelMatrix ) * normal;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;

const FRAGMENT = /* glsl */ `
  uniform float strength;
  uniform vec4 clear[ 2 ];
  varying vec3 vWorld;
  varying vec3 vNormalWorld;
  void main() {
    vec3 way = vWorld - cameraPosition;
    float far = length( way );
    vec3 view = way / far;
    // Close to the camera it would fill the picture.
    float seen = strength * smoothstep( 0.45, 0.95, far );
    for ( int i = 0; i < 2; i ++ ) {
      vec3 middle = clear[ i ].xyz - cameraPosition;
      float radius = clear[ i ].w;
      float along = dot( middle, view );
      float beside = length( middle - view * along );
      float isBefore = smoothstep( 0.0, 0.5 * radius, along + radius - far );
      seen *= 1.0 - isBefore * ( 1.0 - smoothstep( 0.75 * radius, 1.25 * radius, beside ) );
    }
    if ( seen < 0.01 ) discard;
    vec3 n = normalize( vNormalWorld );
    float edge = 1.0 - abs( dot( n, view ) );
    vec3 color = mix( vec3( 0.62, 0.72, 0.80 ), vec3( 0.93, 0.97, 1.0 ), 0.5 + 0.5 * n.y );
    gl_FragColor = vec4( mix( color, vec3( 1.0 ), edge * edge ), seen * ( 0.36 + 0.5 * edge * edge ) );
  }`;
