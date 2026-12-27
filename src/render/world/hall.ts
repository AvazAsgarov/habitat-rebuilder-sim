/**
 * The sports hall around the field. Its light is computed once, here: walls and furniture carry
 * their finished brightness and are drawn unlit. The same hall, seen from the middle of the field,
 * is the environment that lights and reflects in everything else.
 */
import {
  Color,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  Scene,
  Vector3,
  type BufferGeometry,
  type Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { FIELD_SIZE, MAT_THICKNESS } from '../../spec/field';
import { clamp, type Vec3 } from '../../shared/math';
import { createRandom } from '../../shared/random';
import { rehearse } from '../rehearsal';
import { FLOOR_SHADE_SIZE, PARQUET_SIZE } from '../shade/recipes';
import { Sculpt, type Finish } from '../shade/sculpt';
import { surfaceMaterial } from '../shade/surface';
import { BARS, HALL, WINDOWS, type Pane } from './windows';

const FLOOR = -MAT_THICKNESS;

const plain = (color: number, glow?: number): Finish => ({
  color,
  roughness: 1,
  ...(glow === undefined ? {} : { glow }),
});
const WALL = plain(0xe8ebee);
const PANELS = [plain(0xd8c9b0), plain(0xd4c4aa), plain(0xdbcdb6), plain(0xd1c1a6)];
const FRAME = plain(0x5b6066);
const CEILING = plain(0xeef0f2);
const BEAM = plain(0xc79b68);
const BENCH = plain(0xbf9c6e);
const DARK = plain(0x7d8288);
const GYM_MAT = plain(0x3f6fa8);

const SKY = new Color(5.4, 6, 6.6);
/** Middle of a basketball hoop: metres in front of the side wall, and its place along the wall. */
const HOOP = { reach: 1.16, z: 1 } as const;
const LAMPS = Array.from({ length: 4 }, (_, i) => -7 + i * 4.8);

/** Daylight that reaches a point: a base level plus each window as a small bright area. */
function daylight(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
  let sum = 0.52 + 0.1 * ny;
  for (const { corner, along, width, height, normal } of WINDOWS) {
    const dx = corner[0] + along[0] * width * 0.5 - x;
    const dy = corner[1] + height * 0.5 - y;
    const dz = corner[2] + along[2] * width * 0.5 - z;
    const r2 = dx * dx + dy * dy + dz * dz + 1.5;
    const r = Math.sqrt(r2);
    const here = (dx * nx + dy * ny + dz * nz) / r;
    const there = -(dx * normal[0] + dy * normal[1] + dz * normal[2]) / r;
    if (here > 0 && there > 0) sum += (2.6 * width * height * here * there) / (Math.PI * r2);
  }
  return sum;
}

function buildRoom(): BufferGeometry {
  const { minX, maxX, minZ, maxZ, top } = HALL;
  const room = new Sculpt();

  /** A wall in patches of about a metre, so that the light can change across it. */
  const patches = (corner: Vec3, u: Vec3, v: Vec3, finish: Finish | readonly Finish[]): void => {
    const nu = Math.max(1, Math.round(Math.hypot(...u) / 1.2));
    const nv = Math.max(1, Math.round(Math.hypot(...v) / 1.2));
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const at = (k: 0 | 1 | 2): number => corner[k] + (u[k] * i) / nu + (v[k] * j) / nv;
        room.finish('length' in finish ? finish[(i * 7) % finish.length]! : finish);
        room.sheet(
          [at(0), at(1), at(2)],
          [u[0] / nu, u[1] / nu, u[2] / nu],
          [v[0] / nv, v[1] / nv, v[2] / nv],
        );
      }
    }
  };
  const width = maxX - minX;
  const depth = maxZ - minZ;
  const panel = 1.45;
  const walls: { corner: Vec3; along: Vec3; normal: Vec3; length: number }[] = [
    { corner: [minX, 0, maxZ], along: [0, 0, -1], normal: [1, 0, 0], length: depth },
    { corner: [minX, 0, minZ], along: [1, 0, 0], normal: [0, 0, 1], length: width },
    { corner: [maxX, 0, minZ], along: [0, 0, 1], normal: [-1, 0, 0], length: depth },
    { corner: [maxX, 0, maxZ], along: [-1, 0, 0], normal: [0, 0, -1], length: width },
  ];
  for (const { corner, along, normal, length } of walls) {
    const at = (s: number, y: number, out = 0): Vec3 => [
      corner[0] + along[0] * s + normal[0] * out,
      y,
      corner[2] + along[2] * s + normal[2] * out,
    ];
    const run = (s: number): Vec3 => [along[0] * s, 0, along[2] * s];
    patches(at(0, panel), run(length), [0, top - panel, 0], WALL);
    patches(at(0, FLOOR + 0.12, 0.04), run(length), [0, panel - 0.12 - FLOOR, 0], PANELS);
    room.finish(DARK).sheet(at(0, FLOOR, 0.05), run(length), [0, 0.12, 0]);
    room.finish(plain(0xe4d8c2)).sheet(at(0, panel, 0.04), run(length), [0, 0.03, 0]);
    // Wide joints: narrower ones would only flicker at this distance.
    const count = Math.round(length / 1.2);
    for (let i = 1; i < count; i++) {
      room
        .finish(plain(0xb09f86))
        .sheet(at((i * length) / count - 0.009, FLOOR + 0.12, 0.045), run(0.018), [
          0,
          panel - 0.12 - FLOOR,
          0,
        ]);
    }
  }
  patches([minX, top, minZ], [width, 0, 0], [0, 0, depth], CEILING);
  for (let i = 0; i < 6; i++) {
    room
      .finish(BEAM)
      .box([width, 0.42, 0.2], [(minX + maxX) / 2, top - 0.21, minZ + 1.9 + i * 3.9], 0.01);
  }

  // Furniture along the walls: far away, simple, in quiet colours.
  for (const x of [-4.2, 1.2, 6.6]) {
    room.finish(BENCH).box([2.6, 0.05, 0.28], [x, 0.36, minZ + 0.75], 0.006);
    room.finish(DARK);
    for (const dx of [-1, 1]) room.box([0.05, 0.36, 0.24], [x + dx, 0.17, minZ + 0.75], 0.004);
  }
  // Wall bars on the piers between the windows.
  for (const x of [-6.9 + 0.075, -2.15 + 0.075, 7.35 + 0.075]) {
    room.finish(BENCH);
    for (const dx of [0, 0.92]) room.box([0.05, 2.5, 0.1], [x + dx, 1.25, minZ + 0.14], 0.004);
    for (let r = 0; r < 13; r++) {
      room.box([0.9, 0.035, 0.03], [x + 0.46, 0.18 + r * 0.185, minZ + 0.17], 0.006);
    }
  }
  room.finish(GYM_MAT);
  for (let k = 0; k < 4; k++) {
    room.box([1.9, 0.1, 1.15], [maxX - 1.5, 0.05 + k * 0.105, -5.2 + (k % 2) * 0.03], 0.02);
  }
  // Hoops on both side walls.
  for (const [x, side] of [
    [minX, 1],
    [maxX, -1],
  ] as const) {
    room.finish(DARK).box([0.9, 0.08, 0.08], [x + side * 0.45, 3.35, HOOP.z], 0.004);
    room.finish(plain(0xf1f1ee)).box([0.04, 1.05, 1.8], [x + side * 0.92, 3.45, HOOP.z], 0.01);
    room.finish(plain(0xd8622a));
    room.box([0.45, 0.025, 0.025], [x + side * HOOP.reach, 3.05, HOOP.z - 0.22], 0.004);
    room.box([0.45, 0.025, 0.025], [x + side * HOOP.reach, 3.05, HOOP.z + 0.22], 0.004);
    room.box([0.025, 0.025, 0.45], [x + side * (HOOP.reach + 0.22), 3.05, HOOP.z], 0.004);
  }
  for (const pane of WINDOWS) frames(room, pane);

  // Multiply by the daylight, then add what shines by itself.
  const geometry = room.build();
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const color = geometry.getAttribute('color');
  for (let i = 0; i < position.count; i++) {
    const light = daylight(
      position.getX(i),
      position.getY(i),
      position.getZ(i),
      normal.getX(i),
      normal.getY(i),
      normal.getZ(i),
    );
    color.setXYZ(i, color.getX(i) * light, color.getY(i) * light, color.getZ(i) * light);
  }
  return geometry;
}

/** Mullions and the sill, a hand's breadth in front of the glass. */
function frames(room: Sculpt, { corner, along, width, height, normal }: Pane): void {
  const bar = (s: number, y: number, w: number, h: number): void => {
    const size: Vec3 = along[0] !== 0 ? [w, h, 0.09] : [0.09, h, w];
    room.box(
      size,
      [
        corner[0] + along[0] * s + normal[0] * 0.05,
        corner[1] + y,
        corner[2] + along[2] * s + normal[2] * 0.05,
      ],
      0.006,
    );
  };
  room.finish(FRAME);
  for (let i = 0; i <= BARS.across; i++) {
    bar((i * width) / BARS.across, height / 2, BARS.width, height);
  }
  for (const y of [0, height * BARS.crossbar, height]) bar(width / 2, y, width, BARS.width);
}

/** Sky and lamps, far brighter than white. */
function buildLights(): BufferGeometry {
  const light = new Sculpt();
  const random = createRandom(5);
  const shade = new Color();
  for (const { corner, along, width, height, normal } of WINDOWS) {
    // Trees far out of focus below, bright haze above.
    const [columns, rows] = [12, 10];
    const grid = Array.from({ length: columns + 1 }, (_, i) =>
      Array.from({ length: rows + 1 }, (_, j) => {
        const t = j / rows;
        const crown = 0.34 + 0.16 * random();
        const sky = clamp((t - crown) / 0.22, 0, 1);
        const leaf = random();
        shade.setRGB(0.8 + 0.12 * leaf, 0.86 + 0.1 * leaf, 0.77 + 0.12 * leaf);
        shade.multiplyScalar(3 + 2.5 * t).lerp(SKY, sky);
        light.tint(shade);
        return light.vertex(
          corner[0] + along[0] * ((i * width) / columns) + normal[0] * 0.01,
          corner[1] + t * height,
          corner[2] + along[2] * ((i * width) / columns) + normal[2] * 0.01,
          ...normal,
        );
      }),
    );
    for (let i = 0; i < columns; i++) {
      for (let j = 0; j < rows; j++) {
        light.quad(grid[i]![j]!, grid[i + 1]![j]!, grid[i + 1]![j + 1]!, grid[i]![j + 1]!);
      }
    }
  }
  light.finish(plain(0xfff6e8, 5));
  for (const x of LAMPS) {
    light.sheet([x - 0.11, HALL.top - 0.45, HALL.minZ + 1.5], [0.22, 0, 0], [0, 0, 19]);
  }
  return light.build();
}

/** The black line around a basketball hoop, 6.75 m from it and straight beside the walls. */
function threePointLine(
  floor: Sculpt,
  side: 1 | -1,
  uv: (point: Vec3) => readonly [number, number],
): void {
  const [radius, straight, width, steps] = [6.75, 6.6, 0.05, 40];
  // On top of the lines that it crosses.
  const height = FLOOR + 0.0025;
  const wall = side < 0 ? HALL.minX : HALL.maxX;
  const hoop = [wall - side * HOOP.reach, HOOP.z] as const;
  const end = Math.asin(straight / radius);
  const edge = (r: number): Vec3[] => [
    [wall, height, hoop[1] - straight + radius - r],
    ...Array.from({ length: steps + 1 }, (_, i): Vec3 => {
      const angle = ((2 * i) / steps - 1) * end;
      return [hoop[0] - side * r * Math.cos(angle), height, hoop[1] + r * Math.sin(angle)];
    }),
    [wall, height, hoop[1] + straight - radius + r],
  ];
  floor.finish(plain(0x55504a));
  const [outer, inner] = [edge(radius), edge(radius - width)].map((points) =>
    points.map((point) => floor.vertex(...point, 0, 1, 0, ...uv(point))),
  );
  for (let i = 0; i + 1 < outer!.length; i++) {
    floor.quad(outer![i]!, outer![i + 1]!, inner![i + 1]!, inner![i]!);
  }
}

export interface Hall {
  readonly meshes: readonly Mesh[];
  /** Renders the light of the hall as seen from the field; again after a lost graphics card. */
  capture(renderer: WebGLRenderer): Promise<WebGLRenderTarget>;
}

export function buildHall(textures: {
  parquet: Texture;
  floorShade: Texture;
  beams: Texture;
}): Hall {
  const unlit = new MeshBasicMaterial({ vertexColors: true });
  const room = new Mesh(buildRoom(), unlit);
  const lights = new Mesh(buildLights(), unlit);
  // A camera exposed for the field shows windows as soft white, not as coloured glare.
  lights.material = new MeshBasicMaterial({
    vertexColors: true,
    color: new Color().setScalar(0.27),
  });

  const { minX, maxX, minZ, maxZ } = HALL;
  const [w, d] = [maxX - minX, maxZ - minZ];
  const uv = ([x, , z]: Vec3): readonly [number, number] => [
    x / PARQUET_SIZE[0],
    z / PARQUET_SIZE[1],
  ];
  // Four strips around the field: nothing is hidden under the mat.
  const hole = FIELD_SIZE / 2 - 0.02;
  const strips: readonly (readonly [number, number, number, number])[] = [
    [minX, maxX, minZ, -hole],
    [minX, maxX, hole, maxZ],
    [minX, -hole, -hole, hole],
    [hole, maxX, -hole, hole],
  ];
  const wood = new Sculpt().finish(plain(0xb9a78c));
  for (const [x0, x1, z0, z1] of strips) {
    wood.sheet([x0, FLOOR, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], uv);
  }
  // Painted court lines, worn like the wood below them.
  const line = (x0: number, x1: number, z0: number, z1: number, color: number): void => {
    wood.finish(plain(color));
    wood.sheet([x0, FLOOR + 0.0015, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], uv);
  };
  for (const z of [-6.6, 9.4]) line(-8.4, 9.8, z, z + 0.05, 0xf3f4f4);
  for (const x of [-8.4, 9.8]) line(x, x + 0.05, -6.6, 9.45, 0xf3f4f4);
  for (const x of [-4.4, 5.6]) line(x, x + 0.05, minZ + 1.6, maxZ - 1.6, 0x4f86a8);
  line(-4.4, 5.65, -3.6, -3.55, 0x4f86a8);
  for (const side of [-1, 1] as const) threePointLine(wood, side, uv);
  const floor = new Mesh(
    wood.build(),
    surfaceMaterial(
      { vertexColors: true, roughness: 0.42 },
      {
        relief: textures.parquet,
        reliefStrength: 0.5,
        floorShade: textures.floorShade,
        floorShadeSize: FLOOR_SHADE_SIZE,
        beams: {
          map: textures.beams,
          area: HALL,
          beside: [0.4, 0.41, 0.45],
          within: [1.42, 1.26, 1],
        },
      },
    ),
  );
  // Nothing out here moves; the shadow of the field's wall is part of the floor shade.
  floor.receiveShadow = false;
  floor.renderOrder = 8;
  room.renderOrder = 9;
  lights.renderOrder = 9;

  return {
    meshes: [room, lights, floor],
    async capture(renderer) {
      const scene = new Scene();
      const shell = [room, lights].map((mesh) => new Mesh(mesh.geometry, unlit));
      // What the floor and the mat send back up.
      const ground = new Sculpt();
      ground.finish(plain(0xb8ad9c, 0.6)).sheet([minX, FLOOR, maxZ], [w, 0, 0], [0, 0, -d]);
      const half = FIELD_SIZE / 2;
      ground
        .finish(plain(0x7d8083, 0.9))
        .sheet([-half, 0.001, half], [FIELD_SIZE, 0, 0], [0, 0, -FIELD_SIZE]);
      const groundMesh = new Mesh(ground.build(), unlit);
      scene.add(...shell, groundMesh);
      scene.background = new Color(0);
      const blend = (generator: PMREMGenerator): WebGLRenderTarget =>
        generator.fromScene(scene, 0, 0.05, 40, { position: new Vector3(0, 0.7, 0) });
      const { stand, ready } = rehearse(renderer);
      const rehearsal = new PMREMGenerator(stand);
      blend(rehearsal).dispose();
      await ready();
      const generator = new PMREMGenerator(renderer);
      const target = blend(generator);
      generator.dispose();
      // Not earlier: its programs live as long as it does.
      rehearsal.dispose();
      groundMesh.geometry.dispose();
      return target;
    },
  };
}
