import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { answersFor, areKept, counted, expectAll, partOf, seedsOf } from './parts';

const all = Array.from({ length: 23 }, (_, seed) => ({ seed }));
const values = { part: '1/1', processes: '1' };
const never = (): void => expect.unreachable('Nothing is played here');

let folder: string | null = null;
afterEach(() => {
  if (folder) rmSync(folder, { recursive: true });
  folder = null;
});

test('the parts of nine computers are all jobs, each once', () => {
  const parts = Array.from({ length: 9 }, (_, i) => partOf(all, `${i + 1}/9`));
  expect(parts.flat()).toHaveLength(all.length);
  expect(new Set(parts.flat())).toEqual(new Set(all));
});

test('seeds are a range or a single one', () => {
  expect(seedsOf('2-5')).toEqual([2, 3, 4, 5]);
  expect(seedsOf('4')).toEqual([4]);
});

test.each(['6-1', '1-x', '1-', ''])('"%s" are no seeds, and that stops it at once', (range) => {
  expect(() => seedsOf(range)).toThrow('no seeds');
});

test.each(['10/9', '0/9', '3', 'x'])('there is no part %s', (part) => {
  expect(() => partOf(all, part)).toThrow('no part');
});

test('what the machines have kept comes together, wherever it lies in the folder', async () => {
  folder = mkdtempSync(join(tmpdir(), 'parts-'));
  for (const part of ['1/2', '2/2']) {
    const own = join(folder, `part-${part[0]}`);
    mkdirSync(own);
    const answers = partOf(all, part).map((job) => ({ job }));
    expect(areKept(answers, { ...values, part, save: join(own, 'part.json') })).toBe(true);
  }
  const answers = await answersFor<object, (typeof all)[number]>(
    all,
    { ...values, join: folder },
    never,
  );
  expect(answers).toHaveLength(all.length);
  expect(areKept(answers, values)).toBe(false);
});

test('a part that nobody keeps is refused before anything is played', async () => {
  await expect(answersFor(all, { ...values, part: '1/2' }, never)).rejects.toThrow('--save');
});

test('every answer says how many there are and how many are still to come', () => {
  const said: string[] = [];
  const onAnswer = counted<string>(12, (answer, progress) => said.push(`${progress} ${answer}`));
  for (const { seed } of all.slice(0, 12)) onAnswer(`seed ${seed}`);
  expect([said[0], said.at(-1)]).toEqual([' 1 of 12 seed 0', '12 of 12 seed 11']);
});

test('a job without an answer is an error', () => {
  const answers = all.map((job) => ({ job }));
  expect(() => expectAll(all, answers)).not.toThrow();
  expect(() => expectAll(all, answers.slice(1))).toThrow('{"seed":0}');
});
