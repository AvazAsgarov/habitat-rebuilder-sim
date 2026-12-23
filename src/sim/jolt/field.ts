/** Everything that never moves: mat, perimeter, bumper and containers. */
import type { Vec3 } from '../../shared/math';
import {
  BUMPER,
  BUMPER_PROFILE,
  CONTAINER,
  CONTAINER_SPOTS,
  FIELD_SIZE,
  WALL_HEIGHT,
  type ContainerSpot,
} from '../../spec/field';
import { LAYER, type Engine } from './engine';
import { box, compoundOf, hull } from './shapes';

/**
 * Walls and floors are thicker than the real ones on the side nobody sees, so that a fast piece
 * cannot jump through them within one step.
 */
const MAT_DEPTH = 0.2;
const PERIMETER_DEPTH = 0.1;
const CONTAINER_WALL = 0.004;
const CONTAINER_DEPTH = 0.02;

const HALF = FIELD_SIZE / 2;
const UNTURNED = [0, 0, 0, 1] as const;

export function addField(engine: Engine): void {
  addMat(engine);
  addPerimeter(engine);
  addBumper(engine);
  for (const spot of CONTAINER_SPOTS) addContainer(engine, spot);
}

function addMat(engine: Engine): void {
  const side = FIELD_SIZE + 2 * PERIMETER_DEPTH;
  engine.add({
    ref: 'mat',
    shape: box(engine, [side, MAT_DEPTH, side]),
    layer: LAYER.ground,
    surface: 'mat',
    position: [0, -MAT_DEPTH / 2, 0],
  });
}

function addPerimeter(engine: Engine): void {
  const middle = HALF + PERIMETER_DEPTH / 2;
  const long = FIELD_SIZE + 2 * PERIMETER_DEPTH;
  const wall = (x: number, z: number, size: Vec3) => ({
    shape: box(engine, size),
    at: [x, WALL_HEIGHT / 2, z] as Vec3,
  });
  engine.add({
    ref: 'perimeter',
    shape: compoundOf(engine, [
      wall(middle, 0, [PERIMETER_DEPTH, WALL_HEIGHT, long]),
      wall(-middle, 0, [PERIMETER_DEPTH, WALL_HEIGHT, long]),
      wall(0, middle, [long, WALL_HEIGHT, PERIMETER_DEPTH]),
      wall(0, -middle, [long, WALL_HEIGHT, PERIMETER_DEPTH]),
    ]),
    layer: LAYER.fixed,
    surface: 'plastic',
  });
}

function addBumper(engine: Engine): void {
  engine.add({
    ref: 'bumper',
    shape: hull(
      engine,
      [-HALF, HALF].flatMap((x) =>
        BUMPER_PROFILE.map(([offset, height]): Vec3 => [x, height, offset]),
      ),
    ),
    layer: LAYER.ground,
    // The yellow lid is the whole flat top.
    surface: (_, height) => (height > BUMPER.height - 0.0005 ? 'lid' : 'rubber'),
    position: [0, 0, BUMPER.centerZ],
  });
}

function addContainer(engine: Engine, { team, index, position }: ContainerSpot): void {
  engine.add({
    ref: `container:${team}:${index}:floor`,
    shape: box(engine, [CONTAINER.bottomLength, CONTAINER_DEPTH, CONTAINER.bottomWidth]),
    layer: LAYER.fixed,
    surface: 'plastic',
    position: [position[0], CONTAINER.floor - CONTAINER_DEPTH / 2, position[2]],
  });
  engine.add({
    ref: `container:${team}:${index}:wall`,
    shape: compoundOf(
      engine,
      containerWalls().map((points) => ({
        shape: hull(engine, points),
        at: [0, 0, 0],
        rotation: UNTURNED,
      })),
    ),
    layer: LAYER.fixed,
    surface: 'plastic',
    position,
  });
}

/** Four sloped walls that share their corner edges, so that there is no gap between them. */
function containerWalls(): Vec3[][] {
  const levels = [
    { y: 0, x: CONTAINER.bottomLength / 2, z: CONTAINER.bottomWidth / 2 },
    {
      y: CONTAINER.height,
      x: CONTAINER.topLength / 2 - CONTAINER.wall,
      z: CONTAINER.topWidth / 2 - CONTAINER.wall,
    },
  ];
  /** The corner in quarter `quarter`, on the inner face or `out` metres behind it. */
  const corner = (quarter: number, out: number): Vec3[] => {
    const signX = quarter === 0 || quarter === 3 ? 1 : -1;
    const signZ = quarter < 2 ? 1 : -1;
    return levels.map(({ x, y, z }): Vec3 => [signX * (x + out), y, signZ * (z + out)]);
  };
  return [0, 1, 2, 3].map((quarter) => {
    const next = (quarter + 1) % 4;
    return [quarter, next].flatMap((q) => [...corner(q, 0), ...corner(q, CONTAINER_WALL)]);
  });
}
