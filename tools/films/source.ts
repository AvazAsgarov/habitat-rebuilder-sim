/** Short names for the code that a film is made of. When one changes, something is made again. */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const STAGE = 'tools/films/stage';
const PLACES = {
  /** How a film looks. */
  films: ['src', STAGE],
  /** How a match runs, whoever looks at it from wherever. */
  matches: [
    ...['shared', 'spec', 'robots', 'sim', 'rules', 'control', 'modes'].map(
      (part) => `src/${part}`,
    ),
    ...[`${STAGE}/play.ts`, `${STAGE}/cues.ts`],
  ],
  /** How the takes become films, loops and pictures. */
  cuts: ['edit', 'page.ts', 'films.ts', 'cut.mjs', 'mix.mjs', 'share.mjs'].map(
    (part) => `tools/films/${part}`,
  ),
};

const filesIn = (place: string): string[] =>
  statSync(place).isFile()
    ? [place]
    : readdirSync(place, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && !entry.name.includes('.test.'))
        // Windows writes a path in another way, but the code is the same there.
        .map((entry) => join(entry.parentPath, entry.name).replaceAll('\\', '/'))
        .sort();

export function sourceOf(what: keyof typeof PLACES = 'films'): string {
  const hash = createHash('sha1');
  for (const file of PLACES[what].flatMap(filesIn)) hash.update(readFileSync(file));
  return hash.digest('hex').slice(0, 12);
}
