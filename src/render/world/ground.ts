/** The foam mat and the tape lines on it. */
import { Mesh, type Texture } from 'three';
import {
  FIELD_SIZE,
  MAT_TILE,
  PLAN,
  rectToWorld,
  TAPE_WIDTH,
  type FloorRect,
} from '../../spec/field';
import { MAT_COLOR, TAPE_COLOR } from '../shade/palette';
import { CLOTH_SIZE, FLOOR_SHADE_SIZE, GRAIN_SIZE } from '../shade/recipes';
import { Sculpt } from '../shade/sculpt';
import { surfaceMaterial } from '../shade/surface';

/** Real tape is 0.4 mm thick; one more tenth keeps far pictures free of flicker. */
const TAPE_HEIGHT = 0.0005;

const { bluePlot, redPlot, nursery, blueTape, redTape } = PLAN;
const inner = (rect: FloorRect, sides: Partial<Record<keyof FloorRect, true>>): FloorRect => ({
  minX: rect.minX + (sides.minX ? TAPE_WIDTH : 0),
  maxX: rect.maxX - (sides.maxX ? TAPE_WIDTH : 0),
  minZ: rect.minZ + (sides.minZ ? TAPE_WIDTH : 0),
  maxZ: rect.maxZ - (sides.maxZ ? TAPE_WIDTH : 0),
});

/** Every strip of tape on the mat; strips meet without overlapping. */
export function tapeStrips(): { color: keyof typeof TAPE_COLOR; rect: FloorRect }[] {
  const plot = (color: 'blue' | 'red'): { color: 'blue' | 'red'; rect: FloorRect }[] => {
    const all = rectToWorld(color === 'blue' ? bluePlot : redPlot);
    const free = inner(all, { minZ: true, [color === 'blue' ? 'maxX' : 'minX']: true });
    const side =
      color === 'blue'
        ? { ...all, minX: free.maxX, minZ: free.minZ }
        : { ...all, maxX: free.minX, minZ: free.minZ };
    return [
      { color, rect: { ...all, maxZ: free.minZ } },
      { color, rect: side },
    ];
  };
  const field = rectToWorld(nursery);
  const free = inner(field, { minX: true, maxX: true, minZ: true });
  return [
    { color: 'blue', rect: rectToWorld(blueTape) },
    { color: 'red', rect: rectToWorld(redTape) },
    { color: 'green', rect: { ...field, maxZ: free.minZ } },
    { color: 'green', rect: { ...field, maxX: free.minX, minZ: free.minZ } },
    { color: 'green', rect: { ...field, minX: free.maxX, minZ: free.minZ } },
    ...plot('blue'),
    ...plot('red'),
  ];
}

export function buildGround(textures: {
  mat: Texture;
  grain: Texture;
  cloth: Texture;
  floorShade: Texture;
}): Mesh[] {
  const half = FIELD_SIZE / 2;
  const repeat = 2 * MAT_TILE;
  const floor = { floorShade: textures.floorShade, floorShadeSize: FLOOR_SHADE_SIZE };

  const mat = new Sculpt()
    .sheet([-half, 0, half], [FIELD_SIZE, 0, 0], [0, 0, -FIELD_SIZE], ([x, , z]) => [
      x / repeat,
      z / repeat,
    ])
    .build();
  const matMesh = new Mesh(
    mat,
    surfaceMaterial(
      { color: MAT_COLOR, roughness: 0.92 },
      {
        ...floor,
        relief: textures.mat,
        detail: textures.grain,
        detailScale: repeat / GRAIN_SIZE,
        detailStrength: 0.6,
      },
    ),
  );

  const tape = new Sculpt();
  for (const { color, rect } of tapeStrips()) {
    tape.finish({ color: TAPE_COLOR[color], roughness: 1 });
    const [w, d] = [rect.maxX - rect.minX, rect.maxZ - rect.minZ];
    // The threads run along the strip.
    tape.sheet([rect.minX, TAPE_HEIGHT, rect.maxZ], [w, 0, 0], [0, 0, -d], ([x, , z]) => [
      x / CLOTH_SIZE,
      z / CLOTH_SIZE,
    ]);
  }
  const tapeMesh = new Mesh(
    tape.build(),
    surfaceMaterial(
      { vertexColors: true, roughness: 0.78 },
      { ...floor, perVertex: true, relief: textures.cloth, reliefStrength: 0.8 },
    ),
  );
  for (const mesh of [matMesh, tapeMesh]) mesh.receiveShadow = true;
  // Drawn after the things that stand on them, so that hidden floor costs nothing.
  matMesh.renderOrder = 6;
  tapeMesh.renderOrder = 5;
  return [matMesh, tapeMesh];
}
