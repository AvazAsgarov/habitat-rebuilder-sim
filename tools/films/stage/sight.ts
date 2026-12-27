/**
 * Finds a side from which the camera sees the hand. Every match throws its cones somewhere else, and
 * a camera near the floor soon has one right before its lens.
 */
import { BUMPER, FIELD_SIZE } from '../../../src/spec/field';
import type { Vec3 } from '../../../src/shared/math';
import type { Shot } from './camera';

/** Something that stands on the floor: its place, how wide it is from its middle, and how high. */
export type Thing = readonly [x: number, z: number, radius: number, height: number];

/** Half the width of what the picture shows: a hand and its piece, in metres. */
const SUBJECT = 0.07;
/** Nothing may be nearer to the lens than this. */
const TOO_NEAR = 0.16;

/** How much of the hand is hidden, as a sum of angles. 0 is a clear view. */
export function hidden({ eye, at }: Pick<Shot, 'eye' | 'at'>, things: readonly Thing[]): number {
  const far = Math.hypot(at[0] - eye[0], at[2] - eye[2]);
  const ahead = [(at[0] - eye[0]) / far, (at[2] - eye[2]) / far] as const;
  let sum = 0;
  for (const [x, z, radius, height] of things) {
    // What the hand is about to take is no obstacle.
    if (Math.hypot(x - at[0], z - at[2]) < SUBJECT) continue;
    const [dx, dz] = [x - eye[0], z - eye[2]];
    const away = Math.hypot(dx, dz);
    // A camera at 5 cm looks over a block, even over one right before its lens.
    if (away < radius + TOO_NEAR && eye[1] < height + 0.02) sum += 2;
    const depth = dx * ahead[0] + dz * ahead[1];
    if (depth <= 0 || depth >= far) continue;
    // The lowest point that has to be seen is the floor below the hand.
    if (eye[1] * (1 - depth / far) > height) continue;
    const aside = Math.abs(dx * ahead[1] - dz * ahead[0]) / depth;
    sum += Math.max(0, SUBJECT / far + radius / depth - aside);
  }
  const beyond = eye[2] - BUMPER.centerZ;
  const edge = BUMPER.width / 2 + 0.03;
  // Inside the bumper, or behind it and too low to look over it.
  if (Math.abs(beyond) < edge && eye[1] < BUMPER.height + 0.03) sum += 3;
  else if (beyond * (at[2] - BUMPER.centerZ) < 0 && eye[1] < 0.2) sum += 1;
  // Outside the field the rail and its posts stand before the lens.
  if (Math.abs(eye[0]) > FIELD_SIZE / 2 - 0.05 || Math.abs(eye[2]) > FIELD_SIZE / 2 - 0.05)
    sum += 3;
  return sum;
}

/** Degrees to walk around the hand. Farther round, the robot itself stands before its hand. */
const TURNS = [0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75];
/** A little less in the way is not worth a long walk. */
const COST_OF_TURN = 0.003;

function around({ eye, at, ...lens }: Shot, [x, , z]: Vec3, degrees: number): Shot {
  const angle = (degrees * Math.PI) / 180;
  const turned = (point: Vec3): Vec3 => {
    const [dx, dz] = [point[0] - x, point[2] - z];
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    return [x + cos * dx - sin * dz, point[1], z + sin * dx + cos * dz];
  };
  return { ...lens, eye: turned(eye), at: turned(at) };
}

/** The same shots, turned about the hand as little as a clear view needs. */
export function withClearView<Shots extends readonly Shot[]>(
  shots: Shots,
  hand: Vec3,
  things: readonly Thing[],
): Shots {
  const choices = TURNS.map((degrees) => shots.map((shot) => around(shot, hand, degrees)));
  const costs = choices.map((choice, i) =>
    choice.reduce(
      (sum, shot) => sum + hidden({ eye: shot.eye, at: hand }, things),
      Math.abs(TURNS[i]!) * COST_OF_TURN,
    ),
  );
  return choices[costs.indexOf(Math.min(...costs))] as unknown as Shots;
}
