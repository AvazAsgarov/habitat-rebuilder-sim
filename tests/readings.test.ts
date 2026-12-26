/** A rule that rests on a decision of ours names the row that explains it. */
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { RULES, wordsFor, type RuleInfo } from '../src/spec/rules';

const rows = new Map(
  [
    ...readFileSync('docs/competition/rule-interpretations.md', 'utf8').matchAll(
      /^\| (\d+) \|(.*)/gm,
    ),
  ].map(([, number, text]) => [Number(number), text!]),
);

test('every decision of ours has its row, and the row is about the same thing', () => {
  const about: Partial<Record<RuleInfo['id'], RegExp>> = {
    'S-TREE': /140/,
    'P-CROSS': /tape/,
    'P-HIT': /pushing/i,
    'P-FIELD': /whole second/,
  };
  const all = [...Object.values(RULES), wordsFor({ rule: 'P-CROSS', onBumper: true })];
  const ours = all.filter(({ reading }) => reading);
  expect(new Set(ours.map(({ id }) => id))).toEqual(new Set(Object.keys(about)));
  for (const { id, reading } of ours) expect(rows.get(reading!.row), id).toMatch(about[id]!);
});
