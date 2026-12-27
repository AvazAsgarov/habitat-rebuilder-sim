import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import { createWorld } from '../sim';
import { IDLE } from '../sim/types';
import { START_POSES, TEAMS, type Team } from '../spec/field';
import { mirrored } from './mirror';
import { packTrack, unpackTrack } from './index';

/** One robot alone on the field, after half a second in a curve with a moving arm. */
async function driven(robotId: string, team: Team): Promise<Float32Array> {
  const world = await createWorld({
    pieces: [],
    robots: [{ team, robotId, pose: START_POSES[team] }],
  });
  const turn = team === 'blue' ? 0.4 : -0.4;
  for (let i = 0; i < world.rate / 2; i++) {
    world.step({ [team]: { ...IDLE, forward: 0.5, turn, pose: i === 0 ? 'carry' : null } });
  }
  const pose = world.frame().robots[0]!.slice();
  world.dispose();
  return pose;
}

test.each(ROBOTS)('$name drives on red as it does on blue, seen in a mirror', async (robot) => {
  const [blue, red] = [await driven(robot.id, 'blue'), await driven(robot.id, 'red')];
  const seen = mirrored(blue, robot);
  const bodies = [...robot.parts, ...robot.wheels].map(({ id }) => id);
  bodies.forEach((id, body) => {
    const [is, wanted] = [red, seen].map((pose) => pose.subarray(body * 7, body * 7 + 7));
    // Not exactly: the engine does not solve the wheels of both sides in the same order.
    for (let i = 0; i < 3; i++) expect(Math.abs(is![i]! - wanted![i]!), id).toBeLessThan(0.003);
    // A quaternion and its opposite are the same rotation.
    const alike = [3, 4, 5, 6].reduce((sum, i) => sum + is![i]! * wanted![i]!, 0);
    expect(Math.abs(alike), id).toBeGreaterThan(0.9995);
  });
  expect(mirrored(seen, robot).every((value, i) => Math.abs(value - blue[i]!) < 1e-6)).toBe(true);
});

test.each(TEAMS)('a run driven on %s comes back on the side that asks for it', async (team) => {
  const robot = ROBOTS[0]!;
  const pose = await driven(robot.id, team);
  const track = packTrack(robot.id, team, { seconds: 1, poseAt: () => pose });
  const other = team === 'blue' ? 'red' : 'blue';
  const xOn = (side?: Team): number => unpackTrack(track, side)!.poseAt(0.5)[0]!;
  expect(Math.sign(xOn(team))).toBe(Math.sign(START_POSES[team].x));
  expect(xOn(other)).toBeCloseTo(-xOn(team), 6);
  expect(xOn()).toBe(xOn(team));
});

test('a run from before 0.6 was driven on blue', async () => {
  const robot = ROBOTS[0]!;
  const pose = await driven(robot.id, 'blue');
  const { team: _, ...old } = packTrack(robot.id, 'blue', { seconds: 1, poseAt: () => pose });
  expect(unpackTrack(old, 'red')!.poseAt(0)[0]).toBeCloseTo(
    -unpackTrack(old, 'blue')!.poseAt(0)[0]!,
    6,
  );
});
