import { expect, test } from 'vitest';
import { createRivalLine, FINISHED_SECONDS } from './rival-line';

type Status = Parameters<ReturnType<typeof createRivalLine>>[0];
const running = (elapsed: number, rivalStandstill?: Status['rivalStandstill']): Status => ({
  ...{ phase: 'running', elapsed },
  ...(rivalStandstill && { rivalStandstill }),
});

test('a stuck robot has its line as long as it is stuck, with a rescue only when one comes', () => {
  const line = createRivalLine();
  expect(line(running(10)).text).toBe('');
  expect(line(running(20, 'waits for rescue')).text).toBe(
    'The other robot is stuck. It waits for a rescue.',
  );
  expect(line(running(60, 'waits for rescue')).text).not.toBe('');
  expect(line(running(61, 'stuck')).text).toBe('The other robot is stuck.');
  expect(line(running(62)).text).toBe('');
  // It may happen again. After the end all robots are off, and everything stands still.
  expect(line(running(90, 'stuck')).text).not.toBe('');
  expect(line({ ...running(180, 'stuck'), phase: 'settling' }).text).toBe('');
});

test('that the other robot has finished is said once, for a few seconds', () => {
  const line = createRivalLine();
  expect(line(running(150, 'finished')).text).toBe('The other robot has finished.');
  expect(line(running(150 + FINISHED_SECONDS - 0.1, 'finished')).text).not.toBe('');
  expect(line(running(150 + FINISHED_SECONDS, 'finished')).text).toBe('');

  // It found something to do before the line was gone by itself, and stops again.
  const other = createRivalLine();
  expect(other(running(100, 'finished')).text).not.toBe('');
  expect(other(running(101)).text).toBe('');
  expect(other(running(102, 'finished')).text).toBe('');
  expect(other(running(170, 'finished')).text).toBe('');
  expect(other(running(171, 'stuck')).text).toBe('The other robot is stuck.');
});
