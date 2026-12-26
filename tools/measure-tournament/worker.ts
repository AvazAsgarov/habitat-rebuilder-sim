/** A child process: plays one match after the other until its parent has no more. */
import { play, type TournamentJob } from './match';

export function main(): void {
  process.on('message', (job: TournamentJob) => {
    void play(job).then((match) => process.send!(match));
  });
  process.send!('ready');
}
