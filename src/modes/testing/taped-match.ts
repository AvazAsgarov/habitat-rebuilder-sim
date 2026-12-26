/** A match that is played once and then driven again with exactly the same keys. */
import { Autopilot } from '../../control/autopilot';
import type { Action } from '../../control/types';
import { getRobot } from '../../robots';
import { headingOf, wrapAngle, type Vec2 } from '../../shared/math';
import { createWorld } from '../../sim';
import type { World, WorldSetup, WorldState } from '../../sim/types';
import { START_POSES } from '../../spec/field';
import { Session, type SessionUpdate } from '../index';

/** What the player did in one step. */
export interface Step {
  readonly held: readonly Action[];
  readonly pressed: readonly Action[];
  readonly rescue?: boolean;
}

/** The world of a session, and what it looked like last. */
export async function startMatch(robotId: string) {
  let seen!: WorldState;
  const makeWorld = async (setup: WorldSetup): Promise<World> => {
    const world = await createWorld(setup);
    const observe = world.observe.bind(world);
    world.observe = () => (seen = observe());
    return world;
  };
  const session = await Session.create(
    {
      ...{ modeId: 'solo-match', robotId, team: 'blue', level: 'easy', treeValue: 140, seed: 5 },
      breakdowns: true,
    },
    makeWorld,
  );
  return { session, look: () => seen };
}

/** One step of play with the keys of the tape. */
export function drive(session: Session, { held, pressed, rescue }: Step): SessionUpdate {
  session.setInput({ held: new Set(held), pressed: new Set(pressed) });
  if (rescue) session.rescue();
  session.step();
  return session.update();
}

/**
 * Points are not sure for a quarter of a second after a piece is let go, and a match goes back only to
 * full seconds. After this wait at the start a full second falls into such a quarter.
 */
const WAIT = 0.7;
/** Seconds of play: it builds trees, is lifted out by its team, and drives where it must not be. */
const BUILDS = 26;
const LIFTED = 6;
export const ROUGH_SECONDS = 45;
/** Over the middle line, and on the other side at full speed into the wall. */
const TRIP: readonly Vec2[] = [
  [0, -0.7],
  [START_POSES.red.x, -0.7],
  [START_POSES.red.x + 1, -0.7],
];
const NEAR = 0.2;

/** A driver to whom everything happens that a match has to remember. */
export function createRoughDriver(robotId: string): (state: WorldState) => Step {
  const autopilot = new Autopilot(getRobot(robotId), 'blue', { seed: 5 });
  let next = 0;
  return (state) => {
    if (state.time < WAIT) return { held: [], pressed: [] };
    if (state.time < BUILDS) {
      const { held, pressed } = autopilot.next(state);
      return { held: [...held], pressed: [...pressed] };
    }
    if (state.time < BUILDS + LIFTED) {
      return { held: ['forward'], pressed: [], rescue: state.time < BUILDS + 1 / 120 };
    }
    const robot = state.robots[0]!;
    const [x, , z] = robot.position;
    const [toX, toZ] = TRIP[next]!;
    if (Math.hypot(toX - x, toZ - z) < NEAR && next < TRIP.length - 1) next += 1;
    const error = wrapAngle(Math.atan2(z - toZ, toX - x) - headingOf(robot.rotation));
    const turn: Action[] = Math.abs(error) < 0.1 ? [] : [error > 0 ? 'left' : 'right'];
    return { held: Math.abs(error) < 0.5 ? ['forward', ...turn] : turn, pressed: [] };
  };
}
