import type { Referee } from '../referee';
import type { RuleEvent } from '../types';
import type { Scene } from './scene';

const RATE = 120;

/** Shows the referee one scene after the other, each for some seconds, and returns what it counted. */
export function play(
  referee: Referee,
  ...parts: readonly (readonly [seconds: number, scene: Scene])[]
): RuleEvent[] {
  const events: RuleEvent[] = [];
  let tick = 0;
  for (const [seconds, scene] of parts) {
    for (let end = tick + Math.round(seconds * RATE); tick < end;) {
      tick += 1;
      events.push(...referee.update({ ...scene.state(tick / RATE), tick }));
    }
  }
  return events;
}

export const rulesOf = (events: readonly RuleEvent[]): string[] =>
  events.map((event) => event.rule);
