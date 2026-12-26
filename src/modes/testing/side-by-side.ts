/** Matches in which each team presses the keys of a tape, alone or beside the other one. */
import { Autopilot } from '../../control/autopilot';
import { getRobot } from '../../robots';
import { createWorld } from '../../sim';
import type { World, WorldSetup, WorldState } from '../../sim/types';
import type { Team } from '../../spec/field';
import { Session, type SessionOptions, type SessionUpdate } from '../index';
import type { Step } from './taped-match';

const RATE = 120;
/** The first block stands in its container. */
const BUILDS = 12 * RATE;
const STEPS = BUILDS + 5 * RATE;
export const ROBOTS: Record<Team, string> = { blue: 'class-bot-plus', red: 'roller-tube' };

const open: Session[] = [];
export const closeAll = (): void => open.splice(0).forEach((session) => session.dispose());

export async function start(change: Partial<SessionOptions>) {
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
export async function play(change: Partial<SessionOptions>, keys: Keys) {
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
export function record(team: Team, robotId = ROBOTS[team]) {
  const autopilot = new Autopilot(getRobot(robotId), team, { seed: 5 });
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
export const again = (tape: readonly Step[]) => {
  let next = 0;
  return (): Step => tape[next++]!;
};
