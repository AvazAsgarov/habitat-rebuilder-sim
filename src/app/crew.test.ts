/** Two people with one robot, from their keys to the physics. */
import { afterEach, beforeAll, expect, test } from 'vitest';
import { crewKeys, KEY_SETS, SIDES, type KeySet, type Side } from '../control';
import type { Action } from '../control/types';
import type { Step } from '../modes/testing/taped-match';
import { closeAll, play, record } from '../modes/testing/side-by-side';
import { People } from './people';

afterEach(closeAll);

/** A tree is begun and the team lifts the robot out: what one player did, and what came of it. */
let tape: readonly Step[];
let alone: Awaited<ReturnType<typeof play>>;
beforeAll(async () => {
  const player = record('blue');
  alone = await play({}, { blue: player.press });
  tape = player.tape;
}, 60_000);

/** Both press their own keys for it. Nobody has a key for everything. */
function byCrew(set: KeySet, driver: Side): () => Step {
  const people = People.crew(set, driver, 'blue');
  const { left, right } = crewKeys(set, driver);
  const codeFor = (action: Action): string => {
    const codes = Object.entries({ ...left, ...right }).filter(([, does]) => does === action);
    expect(codes, `nobody has a key for ${action}`).not.toEqual([]);
    return codes[0]![0];
  };
  let down: string[] = [];
  let at = 0;
  return () => {
    const { held, pressed, rescue } = tape[at++]!;
    const again = pressed.map(codeFor);
    const wanted = [...new Set([...held.map(codeFor), ...again])];
    for (const code of down)
      if (!wanted.includes(code) || again.includes(code)) people.release(code);
    for (const code of wanted) expect(people.press(code)).toBe(true);
    down = wanted;
    return { ...people.takeHands()[0]!, rescue };
  };
}

test.each(KEY_SETS.flatMap((set) => SIDES.map((driver) => ({ id: set.id, driver, set }))))(
  'with the $id and the driver on the $driver a crew plays the match of one player',
  async ({ set, driver }) => {
    const crew = await play({ crew: true }, { blue: byCrew(set, driver) });
    expect(crew.said.blue).not.toEqual([]);
    expect(crew).toEqual(alone);
  },
  60_000,
);
