/** The autopilot can run in a player's browser: no step of it may ever hang, whatever it sees. */
import { expect, test } from 'vitest';
import { ROBOTS } from '../../robots';
import { createRandom } from '../../shared/random';
import { createWorld, fillNursery } from '../../sim';
import type { PieceState, WorldState } from '../../sim/types';
import { CONTAINER_SPOTS, START_POSES } from '../../spec/field';
import { Autopilot } from '.';

const SECONDS = 60;
const STEP = 0.1;
/** An endless loop looks at the pieces again and again. A normal step does it a few times. */
const MOST_LOOKS = 500;

type Change = (state: WorldState) => Partial<WorldState>;

const pieces =
  (change: (piece: PieceState, state: WorldState) => Partial<PieceState>): Change =>
  (state) => ({ pieces: state.pieces.map((piece) => ({ ...piece, ...change(piece, state) })) });

const robotAt =
  (x: number, z: number): Change =>
  ({ robots }) => ({ robots: robots.map((robot) => ({ ...robot, position: [x, 0, z] })) });

const fallen = { rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2] } as const;
const [ownContainer, , , , otherContainer] = CONTAINER_SPOTS;

const SITUATIONS: Record<string, Change> = {
  'the robot cannot move': () => ({}),
  'there are no pieces': () => ({ pieces: [] }),
  'every piece has fallen over': pieces(() => fallen),
  'only cones are left': pieces(({ kind }) => (kind === 'block' ? fallen : {})),
  'only blocks are left': pieces(({ kind }) => (kind === 'cone' ? fallen : {})),
  'every piece hangs in the hand': pieces((_, { robots: [robot] }) => ({
    position: [robot!.toolPoint[0], 0.3, robot!.toolPoint[2]],
  })),
  'the robot stands on the bumper': robotAt(-1.1, 0.14),
  'the robot is stuck in its own container': robotAt(
    ownContainer!.position[0],
    ownContainer!.position[2],
  ),
  "the robot is in the opponent's corner": robotAt(
    otherContainer!.position[0],
    otherContainer!.position[2] + 0.3,
  ),
  'the robot is outside the field': robotAt(5, 5),
};

test.each(ROBOTS.flatMap((robot) => Object.keys(SITUATIONS).map((name) => ({ robot, name }))))(
  '$robot.name goes on when $name',
  async ({ robot, name }) => {
    const world = await createWorld({
      pieces: fillNursery(createRandom(1)),
      robots: [{ team: 'blue', robotId: robot.id, pose: START_POSES.blue }],
    });
    const start = world.observe();
    world.dispose();
    const still = { ...start, ...SITUATIONS[name]!(start) };
    let looks = 0;
    const seen = (time: number): WorldState => ({
      ...still,
      time,
      get pieces() {
        looks += 1;
        if (looks > MOST_LOOKS) throw new Error('This step does not end');
        return still.pieces;
      },
    });
    const autopilot = new Autopilot(robot, 'blue', { seconds: SECONDS });
    for (let time = 0; time < SECONDS; time += STEP) {
      looks = 0;
      expect(autopilot.next(seen(time))).toBeDefined();
    }
  },
);

test('a robot that cannot get away asks its team for help', async () => {
  const world = await createWorld({
    pieces: fillNursery(createRandom(1)),
    robots: [{ team: 'blue', robotId: ROBOTS[0]!.id, pose: START_POSES.blue }],
  });
  const start = world.observe();
  world.dispose();
  const autopilot = new Autopilot(ROBOTS[0]!, 'blue');
  let asked = 0;
  for (let time = 0; time < SECONDS; time += STEP) {
    autopilot.next({ ...start, time });
    if (autopilot.wantsRescue) asked += 1;
  }
  expect(asked).toBeGreaterThan(0);
});
