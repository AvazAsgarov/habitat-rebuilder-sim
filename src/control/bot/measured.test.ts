import { expect, test } from 'vitest';
import { ROBOTS } from '../../robots';
import { botMeasuredOf } from './measured';

test.each(ROBOTS.map(({ id }) => id))('%s: every level is clearly better than the last', (id) => {
  const measured = botMeasuredOf(id);
  expect(measured, 'Run `npm run measure:bot` after adding a robot').toBeDefined();
  const { rookie, regular, champion } = measured!;
  expect(regular.points).toBeGreaterThan(rookie.points * 1.2);
  expect(champion.points).toBeGreaterThan(regular.points * 1.2);
});
