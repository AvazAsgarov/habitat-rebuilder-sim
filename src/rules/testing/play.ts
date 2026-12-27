/** Plays made-up scenes to a referee, for the tests of the rules. */
import type { WorldState } from '../../sim/types';
import { Referee, type RefereeMemory } from '../referee';
import type { RuleEvent } from '../types';
import type { Scene } from './scene';

const RATE = 120;

/** As if the memory had been written to a file and read again. */
export const written = (memory: RefereeMemory): RefereeMemory => JSON.parse(JSON.stringify(memory));

/**
 * Shows the referee one scene after the other, each for some seconds, and returns what it counted.
 *
 * Next to it runs a relay: a new referee for every single step, which knows nothing but the memory
 * that the one before has written down. So every rule test also proves that a match can be saved and
 * continued at each of its steps.
 */
export function play(
  referee: Referee,
  ...parts: readonly (readonly [seconds: number, scene: Scene])[]
): RuleEvent[] {
  const events: RuleEvent[] = [];
  let memory = written(referee.save());
  const relay = (state: WorldState): RuleEvent[] => {
    const next = new Referee({ treeValue: 140 });
    next.restore(memory);
    const counted = next.update(state);
    memory = written(next.save());
    return counted;
  };
  let tick = 0;
  for (const [seconds, scene] of parts) {
    for (let end = tick + Math.round(seconds * RATE); tick < end;) {
      tick += 1;
      const state = { ...scene.state(tick / RATE), tick };
      const counted = referee.update(state);
      if (JSON.stringify(relay(state)) !== JSON.stringify(counted)) {
        throw new Error(`A referee that takes over before step ${tick} counts something else`);
      }
      events.push(...counted);
    }
  }
  return events;
}

export const rulesOf = (events: readonly RuleEvent[]): string[] =>
  events.map((event) => event.rule);
