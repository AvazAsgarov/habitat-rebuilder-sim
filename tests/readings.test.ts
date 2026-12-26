/** What the page of the rules calls a reading of ours has a row in the documents that explains it. */
import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { ALL_READINGS, OFFICIAL_PAGE, READINGS, type ReadingId } from '../src/spec/readings';

const FILE = 'docs/competition/rule-interpretations.md';
const rows = new Map(
  [...readFileSync(FILE, 'utf8').matchAll(/^\| (\d+) \|(.*)/gm)].map(([, number, text]) => [
    Number(number),
    text!,
  ]),
);

/** The question, and what we count. */
const ABOUT: Record<ReadingId, RegExp> = {
  tree: /90 or 140 points.*140, with a 90-point setting/,
  stacking: /stack pieces inside the nursery.*allowed, up to 3 pieces/,
  held: /still held by the robot at the end.*yes, when the clock runs out: 50 for each.*inside the Shared Nursery/,
  shoved: /onto a team's side.*yes, whoever pushed them.*stands still/,
  nursery: /left in the Shared Nursery.*only the team's own side counts/,
  push: /pushing the other robot a "hit".*yes.*may push itself free/,
  bumper: /cross at the bumper.*line of the tapes goes straight on/,
  total: /4 or 5 game scores combined/,
};

test.each(READINGS)('the question "$id" has its row, and we count what the row says', (reading) => {
  expect(rows.get(reading.row)).toMatch(ABOUT[reading.id]);
});

test('the links lead to the official page and to our list', () => {
  expect(readFileSync('docs/competition/rules.md', 'utf8')).toContain(`<${OFFICIAL_PAGE}>`);
  expect(ALL_READINGS.endsWith(`/blob/main/${FILE}`)).toBe(true);
  expect(existsSync(FILE)).toBe(true);
});
