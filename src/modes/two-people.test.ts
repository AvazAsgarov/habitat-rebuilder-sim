/** Two people in one match with real physics: each of them gets the match that they would have alone. */
import { afterEach, expect, test } from 'vitest';
import type { Action } from '../control/types';
import { createWorld } from '../sim';
import { Session, type FriendOpponent } from './index';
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
  /** Red holds these for so many steps. */
  const red = (steps: number, ...held: Action[]) => {
    for (let i = 0; i < steps; i++) {
      session.setInput({ held: new Set(held), pressed: new Set() }, 'red');
      session.step();
    }
    const { robot, friend, scores } = session.update().status;
    return { own: friend!, other: robot, lost: scores.red!.playPenalties };
  };
  // Out of the Starting Plot: inside it the team may touch the robot for nothing.
  red(150, 'forward');
  const tapped = red(12, 'rescue');
  expect(tapped).toMatchObject({ own: { rescueIn: null, isRescueAsked: true }, lost: 0 });
  expect(tapped.other.isRescueAsked).toBe(false);
  // The finger lies on both keys for nearly half a second.
  red(12, 'back');
  const slipped = red(59, 'back', 'rescue');
  expect(slipped).toMatchObject({ own: { rescueIn: null }, lost: 0 });
  expect(slipped.own.speed, 'it drives on').toBeGreaterThan(0.1);
  // Forward again, for longer than it went back.
  expect(red(120, 'forward')).toMatchObject({ own: { rescueIn: null }, lost: 0 });
  const held = red(60, 'rescue');
  expect(held.own).toMatchObject({ rescueIn: expect.any(Number), isRescueAsked: false });
  expect(held.other.rescueIn).toBeNull();
  // It stays down until the robot stands again, and that is still one rescue.
  expect(red(7 * 120, 'rescue')).toMatchObject({ own: { rescueIn: null }, lost: -50 });
}, 60_000);

test('only a key that goes down while the robot can drive counts for a rescue', async () => {
  const { session } = await start({ modeId: 'friend-match', opponent: FRIEND });
  const { session: later } = await start({ modeId: 'friend-match', opponent: FRIEND });
  const red = (match: Session, steps: number, ...held: Action[]) => {
    for (let i = 0; i < steps; i++) {
      match.setInput({ held: new Set(held), pressed: new Set() }, 'red');
      match.step();
    }
    const { friend, scores, phase } = match.update().status;
    return { phase, own: friend!, lost: scores.red!.playPenalties };
  };
  // Somebody rests on the key since before the start.
  const early = await Session.create(
    {
      ...{ modeId: 'friend-match', robotId: ROBOTS.blue, team: 'blue', opponent: FRIEND },
      ...{ level: 'easy', treeValue: 140, seed: 5 },
    },
    (setup) => createWorld(setup),
  );
  while (early.update().status.phase === 'countdown') red(early, 1, 'rescue');
  expect(red(early, 120, 'rescue').own).toMatchObject({ rescueIn: null, isRescueAsked: false });
  early.dispose();

  // Somebody cannot wait and presses it again just before the robot stands.
  red(session, 150, 'forward');
  expect(red(session, 60, 'rescue').own.rescueIn).toEqual(expect.any(Number));
  while (red(session, 1).own.rescueIn! > 0.05);
  expect(red(session, 240, 'rescue')).toMatchObject({ own: { rescueIn: null }, lost: -50 });
  red(session, 1);
  expect(red(session, 60, 'rescue').lost, 'a new press costs again').toBe(-100);

  // Inside the Starting Plot the team may touch the robot, and the display knows it.
  expect(red(later, 1).own.isRescueFree).toBe(true);
  expect(red(later, 60, 'rescue')).toMatchObject({ own: { isRescueFree: true }, lost: 0 });
  expect(red(later, 7 * 120)).toMatchObject({ own: { rescueIn: null }, lost: 0 });
  expect(red(later, 150, 'forward').own.isRescueFree).toBe(false);
}, 60_000);

test('a crew that goes back takes neither the words nor the held key along', async () => {
  const { session } = await start({ modeId: 'solo-match', crew: true });
  const hold = (steps: number, ...held: Action[]) => {
    for (let i = 0; i < steps; i++) {
      session.setInput({ held: new Set(held), pressed: new Set() });
      session.step();
    }
    return session.update().status;
  };
  hold(150, 'forward');
  // In every kept moment the key is down, but never for long enough.
  for (let i = 0; i < 40; i++) {
    hold(50, 'rescue');
    hold(1);
  }
  expect(session.rewind()).toBe(true);
  let status = session.update().status;
  expect(status.robot.isRescueAsked).toBe(false);
  while (status.phase === 'countdown') status = hold(1, 'rescue');
  status = hold(120, 'rescue');
  expect(status).toMatchObject({
    robot: { rescueIn: null },
    scores: { blue: { playPenalties: 0 } },
  });
  hold(1);
  expect(hold(60, 'rescue').robot.rescueIn).toEqual(expect.any(Number));
}, 60_000);
