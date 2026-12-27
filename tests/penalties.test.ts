/** The table of the penalties in the documents and the numbers in the simulator say the same. */
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { COUNTED, RULES, type PenaltyId } from '../src/spec/rules';

const text = readFileSync('docs/competition/rules.md', 'utf8');
/** ID, what happens, points, when it is counted. */
const rows = new Map(
  [...text.matchAll(/^\| (P-\w+) \|.*\| (-\d+) ([^|]+) \|[^|]+\|$/gm)].map((row) => [
    row[1]!,
    { line: row[0], points: Number(row[2]), counted: row[3]! },
  ]),
);
const SAID: Record<string, readonly string[]> = {
  'each time': ['each time'],
  'per piece': ['each piece'],
  // The official words leave open what a contact is. Readings 10 and 30 say what we count.
  'per contact': ['each piece', 'each touch'],
};

test.each(Object.keys(COUNTED) as PenaltyId[])('%s costs what the table says', (id) => {
  const row = rows.get(id);
  expect(row, `its row in the table: | ${id} | ... | -50 each time | ... |`).toBeDefined();
  const { line, points, counted } = row!;
  expect(points, line).toBe(RULES[id].points);
  const words = Object.keys(SAID);
  expect(words, `${line}\nBehind the points stands one of "${words.join('", "')}"`).toContain(
    counted,
  );
  expect(SAID[counted], line).toContain(COUNTED[id]);
});
