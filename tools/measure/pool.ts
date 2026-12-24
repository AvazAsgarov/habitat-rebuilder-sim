/** Spreads jobs over several child processes. */
import { fork, type Serializable } from 'node:child_process';

export function runAll<Job extends object, Answer extends object>(
  jobs: readonly Job[],
  processes: number,
  onAnswer: (answer: Answer) => void,
): Promise<Answer[]> {
  const waiting = [...jobs];
  const answers: Answer[] = [];
  const work = (): Promise<void> =>
    new Promise((resolve, reject) => {
      const child = fork(process.argv[1]!);
      child.on('message', (message: Answer | 'ready') => {
        if (message !== 'ready') {
          answers.push(message);
          onAnswer(message);
        }
        const next = waiting.shift();
        if (next) child.send(next as Serializable);
        else child.kill();
      });
      child.on('error', reject);
      child.on('exit', (code) =>
        code ? reject(new Error('A measuring process failed; its message is above')) : resolve(),
      );
    });
  const workers = Array.from({ length: Math.min(processes, jobs.length) }, work);
  return Promise.all(workers).then(() => answers);
}
