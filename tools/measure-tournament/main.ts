/**
 * Plays the matches that the teams of a tournament have among themselves, and writes them into
 * src/modes/tournament/match-book.json. Options after `npm run measure:tournament --`:
 *
 *   --matches 2         how often every two teams play each other (default 6)
 *   --trial             the bots or the physics still change: mark the numbers as a trial
 *   --part 2/9          only the second ninth of these matches
 *   --save part.json    keep the results in a file, and leave the project alone
 *   --join folder       play nothing, but put such files together
 *   --processes 2       matches at the same time (default 1)
 *
 * GitHub plays all of it on many machines: .github/workflows/measure-tournament.yml.
 */
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import type { BookedMatch } from '../../src/modes/tournament/match-book';
import { writeFormatted } from '../measure/files';
import { answersFor, areKept, PART_OPTIONS } from '../measure/parts';
import { bookOf, ENOUGH, jobsFor } from './jobs';
import type { TournamentJob } from './match';

const BOOK = 'src/modes/tournament/match-book.json';

export async function main(args: string[]): Promise<void> {
  const { values } = parseArgs({
    args,
    options: {
      matches: { type: 'string', default: String(ENOUGH) },
      trial: { type: 'boolean', default: false },
      ...PART_OPTIONS,
      processes: { type: 'string', default: '1' },
    },
  });
  const jobs = jobsFor(Number(values.matches));
  const played = await answersFor<TournamentJob, BookedMatch>(jobs, values, (match) =>
    console.log(describe(match)),
  );
  if (areKept(played, values)) return;
  const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
  const book = bookOf(played, { commit, isTrial: values.trial });
  await writeFormatted(BOOK, lines(book));
  console.log(`\n${played.length} matches are in ${BOOK}${book.isTrial ? ', as a trial' : ''}.`);
}

const describe = ({ teams, seed, points, trees }: BookedMatch): string =>
  `${teams.join(' and ')}, ${seed}: ${points.join(' to ')} points, ${trees.join(' to ')} trees`;

/** One line for each entry: that is easier to read, and to compare with the version before. */
const lines = ({ teams, matches, ...head }: ReturnType<typeof bookOf>): string => {
  const list = (items: readonly object[]): string =>
    `[\n${items.map((item) => JSON.stringify(item)).join(',\n')}\n]`;
  const start = JSON.stringify(head, null, 2).slice(0, -2);
  return `${start},\n"teams": ${list(teams)},\n"matches": ${list(matches)}\n}\n`;
};
