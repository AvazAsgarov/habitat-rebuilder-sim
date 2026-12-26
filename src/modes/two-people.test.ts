/** Two people in one match with real physics: each of them gets the match that they would have alone. */
import { afterEach, describe, expect, test } from 'vitest';
import { Autopilot } from '../control/autopilot';
import { getRobot } from '../robots';
import { createWorld } from '../sim';
import type { World, WorldSetup, WorldState } from '../sim/types';
import type { Team } from '../spec/field';
import { Session, type FriendOpponent, type SessionOptions, type SessionUpdate } from './index';
import type { Step } from './testing/taped-match';

const RATE = 120;
/** The first block stands in its container. */
const BUILDS = 12 * RATE;
const STEPS = BUILDS + 5 * RATE;
const ROBOTS: Record<Team, string> = { blue: 'class-bot-plus', red: 'roller-tube' };

const open: Session[] = [];
afterEach(() => open.splice(0).forEach((session) => session.dispose()));

async function start(change: Partial<SessionOptions>) {
  let seen!: WorldState;
  const makeWorld = async (setup: WorldSetup): Promise<World> => {
    const world = await createWorld(setup);
    const observe = world.observe.bind(world);
    world.observe = () => (seen = observe());
    return world;
  };
  const session = await Session.create(
    {
      ...{ modeId: 'solo-match', robotId: ROBOTS.blue, team: 'blue', seed: 5 },
      ...{ level: 'easy', treeValue: 140 },
      ...change,
    },
    makeWorld,
  );
  open.push(session);
  while (session.update().status.phase === 'countdown') session.step();
  return { session, look: () => seen };
}

type Keys = Partial<Record<Team, (state: WorldState) => Step>>;

/** Everything that the referee said and showed about each team, and where everybody ended. */
async function play(change: Partial<SessionOptions>, keys: Keys) {
  const { session, look } = await start(change);
  const said: Record<Team, string[]> = { blue: [], red: [] };
  let update!: SessionUpdate;
  for (let i = 0; i < STEPS; i++) {
    for (const [team, press] of Object.entries(keys) as [Team, (state: WorldState) => Step][]) {
      const { held, pressed, rescue } = press(look());
      session.setInput({ held: new Set(held), pressed: new Set(pressed) }, team);
      if (rescue) session.rescue(team);
    }
    session.step();
    if (i % 12 < 11) continue;
    update = session.update();
    const word = (rule: string | null, time: number) => `${rule} at ${time.toFixed(1)}`;
    for (const { team, rule, time } of update.events) said[team].push(word(rule, time));
    for (const { team, kind, rule, time } of update.moments) {
      if (kind !== 'lead') said[team].push(`${kind} ${word(rule, time)}`);
    }
  }
  return { said, status: update.status, state: look() };
}

/** Places a block, then the team lifts the robot out, and it drives back to where it came from. */
function record(team: Team) {
  const autopilot = new Autopilot(getRobot(ROBOTS[team]), team, { seed: 5 });
  const tape: Step[] = [];
  const press = (state: WorldState): Step => {
    const { length } = tape;
    if (length < BUILDS) {
      const { held, pressed } = autopilot.next(state);
      tape.push({ held: [...held], pressed: [...pressed] });
    } else tape.push({ held: ['back'], pressed: [], rescue: length === BUILDS });
    return tape[length]!;
  };
  return { press, tape };
}
/** The same keys once more, whatever happens. */
const again = (tape: readonly Step[]) => {
  let next = 0;
  return (): Step => tape[next++]!;
};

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

describe('two people who share a robot', () => {
  test('play the same match as one person with the same keys', async () => {
    const { press, tape } = record('blue');
    const one = await play({}, { blue: press });
    const two = await play({ crew: true }, { blue: again(tape) });
    expect(two.said.blue).not.toEqual([]);
    expect(two).toEqual(one);
  }, 60_000);
});
