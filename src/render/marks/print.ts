/** Draws flat patches of tape and paint on the ground, in the light of the hall. One draw call. */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Mesh,
  type Material,
  type Texture,
} from 'three';
import { FLOOR_SHADE_SIZE } from '../shade/recipes';
import { surfaceMaterial } from '../shade/surface';
import type { Patch } from './paint';
import type { Stencil } from './stencil';

const WHITE = new Color(0xeeece6);
const BLACK = new Color(0x1a1b1d);
/** Above the mat and the tapes of the field, and below the soft shadows of what stands there. */
const LIFT = 0.0006;

export class Print {
  readonly geometry = new BufferGeometry();
  private readonly position: BufferAttribute;
  private readonly uv: BufferAttribute;
  private readonly color: BufferAttribute;
  private used = 0;
  private isNew = false;

  constructor(
    private readonly capacity: number,
    private readonly stencil: Stencil,
  ) {
    const attribute = (name: string, size: number): BufferAttribute => {
      const values = new BufferAttribute(new Float32Array(capacity * 4 * size), size);
      values.setUsage(DynamicDrawUsage);
      this.geometry.setAttribute(name, values);
      return values;
    };
    this.position = attribute('position', 3);
    this.uv = attribute('uv', 2);
    this.color = attribute('color', 4);
    const normals = Array.from({ length: capacity * 4 }, () => [0, 1, 0]).flat();
    this.geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
    const corners = Array.from({ length: capacity }, (_, i) =>
      [0, 1, 2, 0, 2, 3].map((corner) => 4 * i + corner),
    ).flat();
    this.geometry.setIndex(corners);
    this.geometry.setDrawRange(0, 0);
  }

  begin(): void {
    this.used = 0;
  }

  add({ middle, right, up, look }: Patch, height: number, strength: number): void {
    if (this.used === this.capacity) return;
    const [left, bottom, end, top] = this.stencil.cut(look);
    const { r, g, b } = look === 'black' ? BLACK : WHITE;
    CORNERS.forEach(([x, y], corner) => {
      const i = this.used * 4 + corner;
      this.write(this.position, i, [
        middle[0] + x * right[0] + y * up[0],
        height + LIFT,
        middle[1] + x * right[1] + y * up[1],
      ]);
      this.write(this.uv, i, [x < 0 ? left : end, y < 0 ? bottom : top]);
      this.write(this.color, i, [r, g, b, strength]);
    });
    this.used++;
  }

  end(): void {
    this.geometry.setDrawRange(0, this.used * 6);
    // Most of the time nothing moves, and the graphics card has it all.
    if (this.isNew) {
      for (const values of [this.position, this.uv, this.color]) values.needsUpdate = true;
    }
    this.isNew = false;
  }

  private write({ array, itemSize }: BufferAttribute, i: number, values: readonly number[]): void {
    values.forEach((value, k) => {
      const at = i * itemSize + k;
      const before = array[at];
      array[at] = value;
      if (array[at] !== before) this.isNew = true;
    });
  }
}

/** Seen from above, against the clock. */
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;

export function printMesh(print: Print, stencil: Stencil, floorShade: Texture): Mesh {
  const material = surfaceMaterial(
    {
      vertexColors: true,
      alphaMap: stencil.texture,
      transparent: true,
      depthWrite: false,
      roughness: 0.8,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    },
    { floorShade, floorShadeSize: FLOOR_SHADE_SIZE },
  );
  return lasting(new Mesh(print.geometry, material), 9);
}

/** For meshes whose corners are written anew for a picture: nobody knows their size. */
export function lasting<M extends Material>(
  mesh: Mesh<BufferGeometry, M>,
  renderOrder: number,
): Mesh<BufferGeometry, M> {
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.renderOrder = renderOrder;
  return mesh;
}
