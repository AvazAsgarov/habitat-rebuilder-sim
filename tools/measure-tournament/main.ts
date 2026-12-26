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
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { format } from 'prettier';
import type { BookedMatch } from '../../src/modes/tournament/match-book';
import { runAll } from '../measure/pool';
import { bookOf, ENOUGH, jobsFor, partOf } from './jobs';
import type { TournamentJob } from './match';

const BOOK = 'src/modes/tournament/match-book.json';

export async function main(args: string[]): Promise<void> {
  const { values } = parseArgs({
    args,
    options: {
      matches: { type: 'string', default: String(ENOUGH) },
      trial: { type: 'boolean', default: false },
      part: { type: 'string', default: '1/1' },
      save: { type: 'string' },
      join: { type: 'string' },
      processes: { type: 'string', default: '1' },
    },
  });
  const played = values.join
    ? readParts(values.join)
    : await runAll<TournamentJob, BookedMatch>(
        partOf(jobsFor(Number(values.matches)), values.part),
        Number(values.processes),
        (match) => console.log(describe(match)),
      );
  if (values.save) return writeFileSync(values.save, JSON.stringify(played));
  const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
  const book = bookOf(played, { commit, isTrial: values.trial });
  writeFileSync(BOOK, await format(lines(book), { parser: 'json', printWidth: 100 }));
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

const readParts = (folder: string): BookedMatch[] =>
  readdirSync(folder)
    .filter((file) => file.endsWith('.json'))
    .flatMap((file) => JSON.parse(readFileSync(join(folder, file), 'utf8')) as BookedMatch[]);
