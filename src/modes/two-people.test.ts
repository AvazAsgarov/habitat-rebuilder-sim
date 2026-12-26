/** Two people in one match with real physics: each of them gets the match that they would have alone. */
import { afterEach, expect, test } from 'vitest';
import type { FriendOpponent } from './index';
import { again, closeAll, play, record, ROBOTS } from './testing/side-by-side';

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
