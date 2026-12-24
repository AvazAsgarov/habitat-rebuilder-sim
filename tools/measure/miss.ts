/** How exactly the hand has to come down over a piece. */
import { bringHand } from '../../src/control/autopilot/driving';
import { pressAll } from '../../src/control/autopilot/hand';
import { DEFAULTS } from '../../src/control/autopilot/options';
import { Player, type Keys } from '../../src/control/autopilot/player';
import { inHand } from '../../src/control/autopilot/sight';
import { firstPose, tripsOf, type Take } from '../../src/control/autopilot/trips';
import type { RobotDefinition } from '../../src/robots/types';
import { IDENTITY, type Vec2 } from '../../src/shared/math';
import { createWorld } from '../../src/sim';
import type { World } from '../../src/sim/types';
import { pieceHeight } from '../../src/spec/pieces';
import type { MissJob } from './jobs';

const START = { x: -0.5, z: 1, heading: 0 };
/** The pieces wait in a row in front of the robot. Once it holds one, the way to the next is free. */
const APART = 0.3;
const DIRECTIONS = 8;
/** Millimetres. Larger misses do not happen to anyone who looks. */
const MOST = 24;
/** The hand is brought to the wrong spot this exactly, in metres. */
const EXACT = 0.0007;

function perform<Result>(world: World, player: Player, task: Keys<Result>): Result {
  for (;;) {
    player.see(world.observe());
    const step = task.next();
    if (step.done) return step.value;
    world.step({ [player.team]: player.send(step.value) });
  }
}

/** The pickups of a recipe, without those that are the same as an earlier one. */
export function pickups(robot: RobotDefinition): Pick<MissJob, 'trip' | 'take'>[] {
  const known = new Set<string>();
  return tripsOf(robot).flatMap(({ takes }, trip) =>
    takes.flatMap((_, take) => {
      const name = JSON.stringify(takes.slice(0, take + 1).map(({ press }) => press));
      if (known.has(name)) return [];
      known.add(name);
      return [{ trip, take }];
    }),
  );
}

/**
 * The largest whole number of millimetres by which the hand may miss a piece in any direction, so
 * that the robot then holds this piece and everything that it had before.
 */
export async function allowedMiss(
  robot: RobotDefinition,
  { trip, take }: Pick<MissJob, 'trip' | 'take'>,
): Promise<number> {
  const takes = tripsOf(robot)[trip]!.takes.slice(0, take + 1);
  const newPlayer = () =>
    new Player(robot, 'blue', { ...DEFAULTS, care: { ...DEFAULTS.care, exact: EXACT } });
  const player = newPlayer();
  const { shape } = player;
  const reachOf = ({ press }: Take): number => shape.reach(firstPose(press));
  const spots = takes.map((step, i): Vec2 => {
    return [START.x + shape.axle + reachOf(step) + i * APART, START.z];
  });
  const world = await createWorld({
    pieces: takes.map(({ kind }, i) => ({
      kind,
      position: [spots[i]![0], pieceHeight(kind) / 2, spots[i]![1]],
      rotation: IDENTITY,
    })),
    robots: [{ team: 'blue', robotId: robot.id, pose: START }],
  });
  const step = takes.at(-1)!;
  const [x, z] = spots.at(-1)!;
  perform(world, player, pressAll(player, ['carry']));
  takes.slice(0, -1).forEach((earlier, i) => {
    perform(world, player, bringHand(player, spots[i]!, reachOf(earlier)));
    perform(world, player, pressAll(player, earlier.press));
  });
  perform(world, player, bringHand(player, [x, z], reachOf(step)));
  if (inHand(player).size < take) throw new Error(`${robot.name} lost its load before the test`);
  const saved = world.save();

  const works = (millimetres: number): boolean =>
    Array.from({ length: DIRECTIONS }, (_, i) => (i * 2 * Math.PI) / DIRECTIONS).every((angle) => {
      world.restore(saved);
      const trial = newPlayer();
      const miss = millimetres / 1000;
      const target: Vec2 = [x + miss * Math.cos(angle), z + miss * Math.sin(angle)];
      perform(world, trial, trialRun(trial, target, reachOf(step), step));
      return inHand(trial).size === takes.length;
    });
  let allowed = 0;
  // Big steps first, then the gap between the last that worked and the first that did not. When a
  // miss works in all directions, the smaller ones count as working, too.
  for (const more of [12, 4, 2, 1]) {
    while (allowed + more <= MOST && works(allowed + more)) allowed += more;
  }
  world.dispose();
  return allowed;
}

function* trialRun(player: Player, target: Vec2, reach: number, { press }: Take): Keys {
  // This driver is new to a robot that may hold something: it closes the claw before that opens.
  if (player.own.gripClosed) yield { held: new Set(), pressed: new Set(['grip']) };
  yield* bringHand(player, target, reach);
  yield* pressAll(player, press);
}
