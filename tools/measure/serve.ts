/** A child process: does one job after the other until its parent has no more. */
export function serve<Job extends object, Answer extends object>(
  answer: (job: Job) => Promise<Answer>,
): void {
  process.on('message', (job: Job) => {
    answer(job).then(
      (result) => process.send!(result),
      (error) => {
        console.error(JSON.stringify(job), error);
        process.exit(1);
      },
    );
  });
  // Without a parent nobody waits for the answer.
  process.on('disconnect', () => process.exit());
  process.send!('ready');
}
