/** Two people in one match with real physics: each of them gets the match that they would have alone. */
import { afterEach, expect, test } from 'vitest';
import type { FriendOpponent } from './index';
import type { Action } from '../control/types';
import { again, closeAll, play, record, ROBOTS, start } from './testing/side-by-side';

afterEach(closeAll);

const FRIEND: FriendOpponent = { robotId: ROBOTS.red, level: 'easy' };

test('the same keys give each of two friends the same as in a match alone', async () => {
  const [blue, red] = [record('blue'), record('red')];
  const alone = {
    blue: await play({}, { blue: blue.press }),
    red: await play({ team: 'red', robotId: ROBOTS.red }, { red: red.press }),
  };
  const together = await play(
    { modeId: 'friend-match', opponent: FRIEND },
    { blue: again(blue.tape), red: again(red.tape) },
  );
  expect(alone.blue.said.blue.join()).toContain('P-TOUCH');
  expect(alone.red.said.red.join()).toContain('P-TOUCH');
  expect(together.said).toEqual({ blue: alone.blue.said.blue, red: alone.red.said.red });
  expect(together.status.scores.blue).toEqual(alone.blue.status.scores.blue);
  expect(together.status.scores.red).toEqual(alone.red.status.scores.red);
  // The engine takes the touches of a second robot in another order: far behind the point it differs.
  const { toolPoint, speed, current, ...others } = together.status.friend!;
  expect(alone.red.status.robot).toMatchObject(others);
  toolPoint.forEach((value, i) => {
    expect(value).toBeCloseTo(alone.red.status.robot.toolPoint[i]!, 1);
  });
  expect(speed).toBeCloseTo(alone.red.status.robot.speed, 1);
  expect(current).toBeCloseTo(alone.red.status.robot.current, 1);
}, 60_000);

test('two people hold the key for a rescue: a tap, or a slip while driving, costs nothing', async () => {
  const { session } = await start({ modeId: 'friend-match', opponent: FRIEND });
  /** Red holds these for so many steps, and Blue drives on. */
  const red = (steps: number, ...held: Action[]) => {
    for (let i = 0; i < steps; i++) {
      session.setInput({ held: new Set<Action>(['forward']), pressed: new Set() }, 'blue');
      session.setInput({ held: new Set(held), pressed: new Set() }, 'red');
      session.step();
    }
    const { robot, friend, scores } = session.update().status;
    return { own: friend!, other: robot, lost: scores.red!.playPenalties };
  };
  red(60, 'forward');
  const tapped = red(12, 'rescue');
  expect(tapped).toMatchObject({ own: { rescueIn: null, isRescueAsked: true }, lost: 0 });
  expect(tapped.other.isRescueAsked).toBe(false);
  // The finger lies on both keys for nearly half a second.
  red(30, 'back');
  const slipped = red(59, 'back', 'rescue');
  expect(slipped).toMatchObject({ own: { rescueIn: null }, lost: 0 });
  expect(slipped.own.speed, 'it drives on').toBeGreaterThan(0.1);
  expect(red(120, 'back')).toMatchObject({ own: { rescueIn: null }, lost: 0 });
  // The rules speak only of a robot outside its Starting Plot.
  const held = red(60, 'rescue');
  expect(held.own).toMatchObject({ rescueIn: expect.any(Number), isRescueAsked: false });
  expect(held.other.rescueIn).toBeNull();
  // It stays down until the robot stands again and drives, and that is still one rescue.
  const after = red(7 * 120, 'rescue');
  expect(after).toMatchObject({ own: { rescueIn: null }, lost: -50 });
}, 60_000);
