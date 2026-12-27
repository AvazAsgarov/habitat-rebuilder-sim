/** Spreads jobs over several child processes. */
import { fork, type Serializable } from 'node:child_process';

/**
 * Seconds after which a job must have hung. It needs about 10 of them on a quiet computer, but many
 * more when it gives way to other programs.
 */
const TIME_LIMIT = 900;

export function runAll<Job extends object, Answer extends object>(
  jobs: readonly Job[],
  processes: number,
  onAnswer: (answer: Answer) => void,
): Promise<Answer[]> {
  const waiting = [...jobs];
  const answers: Answer[] = [];
  const work = (): Promise<void> =>
    new Promise((resolve, reject) => {
      const child = fork(process.argv[1]!, process.argv.slice(2, 3));
      let watchdog: NodeJS.Timeout | undefined;
      child.on('message', (message: Answer | 'ready') => {
        if (message !== 'ready') {
          answers.push(message);
          onAnswer(message);
        }
        clearTimeout(watchdog);
        const next = waiting.shift();
        if (!next) return child.kill();
        child.send(next as Serializable);
        watchdog = setTimeout(() => {
          child.kill();
          reject(new Error(`This took more than ${TIME_LIMIT} s: ${JSON.stringify(next)}`));
        }, TIME_LIMIT * 1000);
      });
      child.on('error', reject);
      child.on('exit', (code) =>
        code ? reject(new Error('A measuring process failed; its message is above')) : resolve(),
      );
    });
  const workers = Array.from({ length: Math.min(processes, jobs.length) }, work);
  return Promise.all(workers).then(() => answers);
}
