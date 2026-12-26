/** Blocks and cones of expanded polystyrene, drawn as two instanced meshes. */
import {
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type BufferGeometry,
  InstancedBufferAttribute,
  type MeshStandardMaterial,
  type Texture,
} from 'three';
import type { PieceLook } from '../progress/types';
import { createRandom } from '../shared/random';
import { DENT_STRIDE, STRIDE } from '../sim/frame';
import { BLOCK, CONE, type PieceKind } from '../spec/pieces';
import { FOAM_WHITE, POSTER_COLORS } from './shade/palette';
import { BEADS_SIZE } from './shade/recipes';
import { Sculpt, type Outline } from './shade/sculpt';
import { surfaceMaterial } from './shade/surface';

const EDGE = 0.0008;

function blockGeometry(): BufferGeometry {
  const { radius: r, height } = BLOCK;
  const h = height / 2;
  const geometry = new Sculpt()
    .lathe(
      [
        [0, -h],
        [r - EDGE, -h],
        [r, -h + EDGE],
        [r, h - EDGE],
        [r - EDGE, h],
        [0, h],
      ],
      56,
      0.5,
    )
    .build();
  return unroll(geometry, r, (y) => y);
}

/** Radius and half angle of a cone whose rounded tip ends exactly at its height. */
export function coneProfile(): { profile: Outline; apex: number; halfAngle: number } {
  const { radius, height, tipRadius } = CONE;
  const bottom = -height / 2 + EDGE;
  const centre = height / 2 - tipRadius;
  let apex = height / 2;
  let halfAngle = 0;
  for (let i = 0; i < 30; i++) {
    halfAngle = Math.atan(radius / (apex - bottom));
    apex = centre + tipRadius / Math.sin(halfAngle);
  }
  const tip = Array.from({ length: 6 }, (_, i) => {
    const angle = halfAngle + (i / 5) * (Math.PI / 2 - halfAngle);
    return [tipRadius * Math.cos(angle), centre + tipRadius * Math.sin(angle)] as const;
  });
  const [endR, endY] = tip[0]!;
  // Close together at the bottom: there a robot that drives over a cone presses the foam in.
  const side = [0, 0.02, 0.04, 0.07, 0.11, 0.17, 0.27, 0.45, 0.7].map(
    (t) => [radius + (endR - radius) * t, bottom + (endY - bottom) * t] as const,
  );
  return {
    profile: [[0, -height / 2], [radius - EDGE, -height / 2], ...side, ...tip],
    apex,
    halfAngle,
  };
}

function coneGeometry(): BufferGeometry {
  const { profile, apex, halfAngle } = coneProfile();
  const geometry = new Sculpt().lathe(profile, 44, 0.5).build();
  const uv = geometry.getAttribute('uv');
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  // A cone unrolls into a flat fan, so the beads keep their size up to the tip.
  for (let i = 0; i < uv.count; i++) {
    if (normal.getY(i) < -0.9) {
      uv.setXY(i, position.getX(i) / BEADS_SIZE, position.getZ(i) / BEADS_SIZE);
      continue;
    }
    const slant = (apex - position.getY(i)) / Math.cos(halfAngle);
    const angle = uv.getX(i) * 2 * Math.PI * Math.sin(halfAngle);
    uv.setXY(i, (slant * Math.cos(angle)) / BEADS_SIZE, (slant * Math.sin(angle)) / BEADS_SIZE);
  }
  return geometry;
}

/** Texture coordinates in metres: flat on top and bottom, wrapped around the side. */
function unroll(
  geometry: BufferGeometry,
  radius: number,
  along: (y: number) => number,
): BufferGeometry {
  const uv = geometry.getAttribute('uv');
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  for (let i = 0; i < uv.count; i++) {
    if (Math.abs(normal.getY(i)) > 0.6) {
      uv.setXY(i, position.getX(i) / BEADS_SIZE, position.getZ(i) / BEADS_SIZE);
    } else {
      uv.setXY(
        i,
        (uv.getX(i) * 2 * Math.PI * radius) / BEADS_SIZE,
        along(position.getY(i)) / BEADS_SIZE,
      );
    }
  }
  return geometry;
}

export class Pieces {
  readonly meshes: readonly InstancedMesh[];
  private readonly slots: readonly { mesh: InstancedMesh; index: number; turn: Quaternion }[];
  private readonly material: MeshStandardMaterial;
  /** The last picture had a dent in it. */
  private isDented = false;

  constructor(
    readonly kinds: readonly PieceKind[],
    beads: Texture,
    look: PieceLook,
  ) {
    this.material = surfaceMaterial(
      { roughness: 0.9 },
      { perVertex: true, relief: beads, reliefStrength: 0.85, dents: true },
    );
    const make = (kind: PieceKind, geometry: BufferGeometry): InstancedMesh => {
      const count = kinds.filter((other) => other === kind).length;
      for (const name of DENT) {
        const values = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
        geometry.setAttribute(name, values.setUsage(DynamicDrawUsage));
      }
      const mesh = new InstancedMesh(geometry, this.material, count);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.renderOrder = 1;
      return mesh;
    };
    const meshes = {
      block: make('block', blockGeometry()),
      cone: make('cone', coneGeometry()),
    };
    this.meshes = [meshes.block, meshes.cone];
    const used = { block: 0, cone: 0 };
    const random = createRandom(7);
    this.slots = kinds.map((kind) => ({
      mesh: meshes[kind],
      index: used[kind]++,
      // Pieces are round: turning the picture around their axis hides that they share a texture.
      turn: new Quaternion().setFromAxisAngle(UP, random() * 2 * Math.PI),
    }));
    this.setLook(look);
  }

  setLook(look: PieceLook): void {
    const random = createRandom(11);
    for (const [i, { mesh, index }] of this.slots.entries()) {
      const kind = this.kinds[i]!;
      const palette = POSTER_COLORS[kind];
      color.set(look === 'white' ? FOAM_WHITE : palette[index % palette.length]!);
      // No two pieces of a pack are exactly alike.
      mesh.setColorAt(index, color.multiplyScalar(0.965 + 0.035 * random()));
    }
    for (const mesh of this.meshes) {
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.material.roughness = look === 'white' ? 0.9 : 0.74;
  }

  /** Where a piece is drawn: in which mesh, and which copy in it. */
  slotOf(piece: number): { readonly mesh: InstancedMesh; readonly index: number } {
    return this.slots[piece]!;
  }

  /** `dents` as in a SceneFrame. */
  place(poses: Float32Array, dents: Float32Array | undefined): void {
    this.slots.forEach(({ mesh, index, turn }, i) => {
      position.fromArray(poses, i * STRIDE);
      rotation.fromArray(poses, i * STRIDE + 3).multiply(turn);
      mesh.setMatrixAt(index, matrix.compose(position, rotation, ONE));
    });
    for (const mesh of this.meshes) mesh.instanceMatrix.needsUpdate = true;
    if (dents || this.isDented)
      this.dent(dents ?? new Float32Array(this.kinds.length * DENT_STRIDE));
    this.isDented = dents !== undefined;
  }

  private dent(dents: Float32Array): void {
    this.slots.forEach(({ mesh, index, turn }, i) => {
      // The dent is told as seen from the piece, and the picture of the piece is turned.
      back.copy(turn).invert();
      DENT.forEach((name, k) => {
        const { x, y, z } = position
          .fromArray(dents, i * DENT_STRIDE + k * 3)
          .applyQuaternion(back);
        (mesh.geometry.getAttribute(name) as InstancedBufferAttribute).setXYZ(index, x, y, z);
      });
    });
    for (const { geometry } of this.meshes) {
      for (const name of DENT) geometry.getAttribute(name).needsUpdate = true;
    }
  }

  dispose(): void {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.material.dispose();
  }
}

/** Where a robot presses, and how far into the foam, for each copy. */
const DENT = ['dentPlace', 'dentPush'] as const;
const UP = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);
const matrix = new Matrix4();
const position = new Vector3();
const rotation = new Quaternion();
const back = new Quaternion();
const color = new Color();
