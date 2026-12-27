/** The words about the penalties have to fit where they are shown. */
import { expect, test } from 'vitest';
import { COUNTED, RULES, wordsFor, type PenaltyId } from './rules';

/**
 * A card tells the reason in the middle of a match. So many letters fit before the narrowest card
 * covers the keys below it: the one of two players at 960 x 400, with the warning of a second hit.
 * Measured in Chrome. A single player has room for 95 in the smallest window, 640 x 360, where very
 * large text is no larger. The tips stand on pages that scroll, so no window limits them.
 */
const ROOM = 65;

const reasons = [
  ...(Object.keys(COUNTED) as PenaltyId[]).map((rule) => RULES[rule]),
  wordsFor({ rule: 'P-CROSS', onBumper: true }),
  wordsFor({ rule: 'P-CROSS', inLane: true }),
].map(({ reason }) => reason);

test.each(reasons)('it is short enough for a card: "%s"', (reason) => {
  expect(reason.length).toBeLessThanOrEqual(ROOM);
});
