/** A child process: plays one match after the other until its parent has no more. */
import { play, type BotJob } from './match';

export function main(): void {
  process.on('message', (job: BotJob) => {
    void play(job).then((answer) => process.send!(answer));
  });
  process.send!('ready');
}
