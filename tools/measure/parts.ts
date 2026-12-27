/** Long measurements in parts: many machines play a share each, and one puts the answers together. */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runAll } from './pool';

/** The options for it, for `parseArgs`. */
export const PART_OPTIONS = {
  part: { type: 'string', default: '1/1' },
  save: { type: 'string' },
  join: { type: 'string' },
} as const;

interface PartValues {
  /** Such as 2/3: only the second third of the jobs. */
  readonly part: string;
  /** A file that keeps the answers. The project stays as it is then. */
  readonly save?: string | undefined;
  /** A folder with such files: nothing is played, they are put together. */
  readonly join?: string | undefined;
  /** How many jobs at the same time. */
  readonly processes: string;
}

/** Such as 1-8, or only 4. */
export function seedsOf(range: string): number[] {
  const [, from, to = from] = /^(\d+)(?:-(\d+))?$/.exec(range) ?? [];
  const [first, last] = [Number(from), Number(to)];
  if (!(first <= last)) throw new Error(`These are no seeds: ${range}. Try 1-6`);
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

export function partOf<T>(all: readonly T[], part: string): T[] {
  const [number = NaN, parts = NaN] = part.split('/').map(Number);
  if (!(number >= 1 && number <= parts)) throw new Error(`There is no part ${part}. Try 1/3`);
  return all.filter((_, i) => i % parts === number - 1);
}

/** Tells with every answer how many there are now, such as "12 of 468". */
export function counted<Answer>(
  all: number,
  onAnswer: (answer: Answer, progress: string) => void,
): (answer: Answer) => void {
  let done = 0;
  return (answer) => {
    done += 1;
    onAnswer(answer, `${String(done).padStart(String(all).length)} of ${all}`);
  };
}

/** Does the jobs of this part, or reads what other machines have done. */
export async function answersFor<Job extends object, Answer extends object>(
  jobs: readonly Job[],
  { part, save, join: folder, processes }: PartValues,
  onAnswer: (answer: Answer, progress: string) => void,
): Promise<Answer[]> {
  if (folder === undefined) {
    const own = partOf(jobs, part);
    // Said before anything is played, and not an hour later.
    if (own.length < jobs.length && save === undefined) throw new Error('A part needs --save');
    return runAll(own, Number(processes), counted(own.length, onAnswer));
  }
  return readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.json'))
    .sort()
    .flatMap((file) => JSON.parse(readFileSync(join(folder, file), 'utf8')) as Answer[]);
}

/** True when the answers only go into a file. */
export function areKept(answers: readonly object[], { save }: PartValues): boolean {
  if (save === undefined) return false;
  writeFileSync(save, `${JSON.stringify(answers, null, 2)}\n`);
  return true;
}

/** When one is missing, old numbers would stay in the project and nobody would see it. */
export function expectAll<Job extends object>(
  jobs: readonly Job[],
  answers: readonly { readonly job: Job }[],
): void {
  const done = new Set(answers.map(({ job }) => JSON.stringify(job)));
  const missing = jobs.map((job) => JSON.stringify(job)).filter((name) => !done.has(name));
  if (missing.length > 0) throw new Error(`Nobody has done these:\n${missing.join('\n')}`);
}
