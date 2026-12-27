import { expect, test } from 'vitest';
import { secondsIn, timesOf } from './times';

test('reads the seconds of the unit tests, with colours or without', () => {
  const log = [
    '2026-12-26T23:20:00.1Z  ✓ src/modes/precision/judge.test.ts (39 tests) 169ms',
    '2026-12-26T23:20:01.1Z  \u001b[32m✓\u001b[39m src/sim/tree.test.ts \u001b[2m(12 tests)\u001b[22m\u001b[33m 25123\u001b[2mms\u001b[22m\u001b[39m',
    '2026-12-26T23:20:02.1Z    ✓ a tree stands 5620ms',
    '2026-12-26T23:20:03.1Z  ❯ src/sim/red.test.ts (3 tests | 1 failed) 9000ms',
  ].join('\n');
  expect(secondsIn(log, 'units')).toEqual({
    'src/modes/precision/judge.test.ts': 0.169,
    'src/sim/tree.test.ts': 25.123,
  });
});

test('reads the seconds of the browser tests, also of one that passed the second time', () => {
  const log = [
    '  ✓   1 [chrome] › tests/e2e/all-evening.spec.ts:94:1 › round after round (3.0m)',
    '  ✘   2 [chrome] › tests/e2e/drills.spec.ts:13:3 › a drill › starts (it does) (40.0s)',
    '  ✓   3 [chrome] › tests/e2e/drills.spec.ts:13:3 › a drill › starts (it does) (retry #1) (24.7s)',
    '  ✓   4 [chrome] › tests/e2e/phone.spec.ts:9:1 › a phone (650ms)',
  ].join('\n');
  expect(secondsIn(log, 'browser')).toEqual({
    'all-evening.spec.ts › round after round': 180,
    'drills.spec.ts › a drill › starts (it does)': 24.7,
    'phone.spec.ts › a phone': 0.65,
  });
});

test('takes the mean of the runs, and only slow tests get a line', () => {
  const first = { slow: 30, quick: 1 };
  const second = { slow: 41, quick: 2, new: 3 };
  expect(timesOf([first, second])).toEqual({ usual: 2.3, slow: { slow: 36 } });
});
