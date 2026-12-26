import { expect, test } from 'vitest';
import type { Session } from '../session';
import { runPlan, type LabChoice, type Second } from './run-plan';

const CHOICE: LabChoice = { robotId: 'roller-tube', pace: 'full', treeValue: 140 };

test('the same plan on the same field gives the same curve, and it ends with the result', async () => {
  const heard: Second[] = [];
  let session: Session | undefined;
  const run = await runPlan(CHOICE, 'nearest-first', 3, {
    onSecond: (second) => heard.push(second),
    onSession: (one) => (session = one),
  });
  const { seconds, result } = run;
  // One for the start, one for each second, and the last one has the pieces at rest.
  expect(seconds).toHaveLength(181);
  expect(seconds[0]).toEqual({ total: 0, trees: 0, unfinished: 0, penalties: 0 });
  expect(seconds.at(-1)).toMatchObject({ total: result.score.total, trees: result.score.trees });
  expect(heard).toHaveLength(181);
  expect(heard.slice(0, -1)).toEqual(seconds.slice(0, -1));
  // A bot drives. Without one the robot stands still and nobody has any points.
  expect(result.score.trees).toBeGreaterThan(0);
  // The physics is gone, the recording is not.
  expect(session!.review().end).toBeGreaterThanOrEqual(180);
  const { status } = session!.lookAt(90)!;
  expect(status.scores.blue!.total).toBe(seconds[90]!.total);

  // On a small computer another match takes turns with it, and it may not leave a trace.
  const turn = () => new Promise((resolve) => setTimeout(resolve));
  const giveUp = (_: Second, at: number) =>
    at < 60 ? turn() : Promise.reject(new Error('enough'));
  const [again, other] = await Promise.allSettled([
    runPlan(CHOICE, 'nearest-first', 3, { onSecond: turn }),
    runPlan(CHOICE, 'tree-by-tree', 3, { onSecond: giveUp }),
  ]);
  expect(other.status).toBe('rejected');
  expect(again).toEqual({ status: 'fulfilled', value: run });
}, 180_000);
