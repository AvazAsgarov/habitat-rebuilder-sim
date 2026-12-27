/** A robot in the scene: its meshes, and where the numbers of a picture put them. */
import {
  Mesh,
  Quaternion,
  Vector3,
  type Box3,
  type BufferGeometry,
  type MeshStandardMaterial,
} from 'three';
import type { RobotDefinition } from '../../robots/types';
import { rotate, type Transform, type Vec3 } from '../../shared/math';
import { STRIDE, transformAt } from '../../sim/frame';
import type { Breakable } from '../../sim/types';
import type { Team } from '../../spec/field';
import { reachOf, type Reach } from '../reach';
import type { Limb } from '../spot/skins';
import { placeGear, swing } from './gearing';
import { runChain } from './running';
import type { DrawnRobot } from './shelf';
import type { Fitting, Gearing } from './types';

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

export class RobotModel {
  readonly reach: Reach;
  /** Parts and wheels, in the order of SceneFrame. */
  readonly bodies: readonly Mesh[];
  readonly gears: readonly Gear[];
  readonly fittings: readonly Mounted[];
  readonly limbs: readonly Limb[];
  readonly meshes: readonly Mesh[];
  broken: readonly Breakable[] = [];

  constructor(
    readonly team: Team,
    readonly robot: RobotDefinition,
    look: DrawnRobot,
    material: MeshStandardMaterial,
  ) {
    const meshOf = (geometry: BufferGeometry | undefined, name: string): Mesh => {
      if (!geometry) throw new Error(`${robot.id}: nothing to draw for ${name}`);
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      return mesh;
    };
    const names = [...robot.parts, ...robot.wheels].map(({ id }) => id);
    const partAt = (name: string): number => names.indexOf(name);
    this.reach = reachOf(robot);
    this.bodies = [
      ...robot.parts.map(({ id }) => meshOf(look.parts[id], id)),
      ...robot.wheels.map(({ id }) => meshOf(look.wheels[id], id)),
    ];
    this.gears = Object.entries(look.gearing).map(([id, gearing]) => ({
      mesh: meshOf(look.gears[id], id),
      gearing,
      on: partAt(gearing.on),
      by: partAt(gearing.by),
    }));
    this.fittings = Object.entries(look.fitting).map(([id, fitting]) => ({
      mesh: meshOf(look.fittings[id], id),
      fitting,
      on: partAt(fitting.on),
      ...(fitting.run && { by: partAt(fitting.run.by) }),
    }));
    this.limbs = [
      ...this.bodies.map(({ geometry }, on) => ({ box: boxAround(geometry), on })),
      ...this.fittings.map(({ mesh, on }) => ({ box: boxAround(mesh.geometry), on })),
    ];
    this.meshes = [...this.bodies, ...[...this.gears, ...this.fittings].map(({ mesh }) => mesh)];
  }

  /** `values` is the entry of this robot in SceneFrame.robots. */
  place(values: Float32Array): void {
    this.bodies.forEach((body, i) => putAt(body, values, i));
    for (const { mesh, gearing, on, by } of this.gears) {
      const at = placeGear(gearing, transformAt(values, on), transformAt(values, by));
      place.fromArray(at.position);
      turn.fromArray(at.rotation);
      put(mesh);
    }
    for (const { mesh, fitting, on, by } of this.fittings) {
      if (fitting.run) {
        const [from, to] = [transformAt(values, on), transformAt(values, by!)];
        runChain(mesh, fitting.run, swing(from.rotation, to.rotation));
      }
      putAt(mesh, values, on);
    }
  }

  /** Of what can break, only the shape that fits is there. */
  show(isSeen: boolean): void {
    for (const mesh of this.meshes) mesh.visible = isSeen;
    for (const { mesh, fitting } of this.fittings) {
      const { breaks, isBroken } = fitting;
      if (breaks) mesh.visible &&= isBroken === this.broken.includes(breaks);
    }
  }

  /** The robot's own frame, found from its first part. */
  frameIn(values: Float32Array): Transform {
    const { position, rotation } = transformAt(values, 0);
    const [x, y, z] = rotate(rotation, this.robot.parts[0]!.at);
    return { position: [position[0] - x, position[1] - y, position[2] - z], rotation };
  }

  /** The point between the fingers. */
  toolIn(values: Float32Array): Vec3 {
    const { part, toolPoint } = this.robot.gripper;
    const hand = this.robot.parts.findIndex(({ id }) => id === part);
    const { position, rotation } = transformAt(values, hand);
    const [x, y, z] = rotate(rotation, toolPoint);
    return [position[0] + x, position[1] + y, position[2] + z];
  }
}

export const boxAround = (geometry: BufferGeometry): Box3 => {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  return geometry.boundingBox!;
};

function putAt(mesh: Mesh, values: Float32Array, i: number): void {
  place.fromArray(values, i * STRIDE);
  turn.fromArray(values, i * STRIDE + 3);
  put(mesh);
}

function put(mesh: Mesh): void {
  mesh.matrix.compose(place, turn, ONE);
  mesh.matrixWorldNeedsUpdate = true;
}

const ONE = new Vector3(1, 1, 1);
const place = new Vector3();
const turn = new Quaternion();
