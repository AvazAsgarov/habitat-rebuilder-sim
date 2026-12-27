import { expect, test, vi } from 'vitest';
import { actions, choose, first, second, shownRobots, third, view } from './testing';

test('the picture shows the robot that was chosen, and of quick changes only the last one', () => {
  expect(shownRobots()).toEqual([first]);
  choose({ robotId: second });
  choose({ robotId: third });
  vi.runAllTimers();
  expect(shownRobots()).toEqual([first, third]);
  actions.start('free-practice');
  actions.quit();
  expect(shownRobots()).toEqual([first, third, third]);
});

test('a change of something else does not build the robot again', () => {
  choose({ pieceLook: 'white', modeId: 'solo-match' });
  vi.runAllTimers();
  expect(shownRobots()).toEqual([first]);
});

test('the picture hears what the menu hides, once per change', () => {
  const covered = { left: 0.4, bottom: 0.1 };
  actions.cover(covered);
  actions.cover({ ...covered });
  vi.runAllTimers();
  expect(view.showIdle!.mock.calls.slice(1)).toEqual([[first, { covered, team: 'blue' }]]);
  actions.start('free-practice');
  actions.quit();
  expect(view.showIdle!.mock.lastCall).toEqual([first, { covered, team: 'blue' }]);
});

test('the robot of the next rival stands behind the page of the tournament', () => {
  const covered = { left: 0.6, bottom: 0.3 };
  actions.cover(covered, { robotId: second, isRival: true });
  vi.runAllTimers();
  expect(shownRobots()).toEqual([first, second]);
  actions.cover(covered, null);
  vi.runAllTimers();
  expect(shownRobots()).toEqual([first, second, first]);
});
