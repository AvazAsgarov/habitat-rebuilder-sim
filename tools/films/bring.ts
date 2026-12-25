/**
 * Puts the whole films into the page that GitHub is about to publish. They are too large for the
 * repository, so they hang on our releases. Usage: node tools/films/bring.ts <owner/name> <folder>
 * A page without a film is better than no page: whatever goes wrong here, publishing goes on.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

interface Release {
  readonly tag_name: string;
  readonly draft: boolean;
  readonly prerelease: boolean;
  readonly published_at: string | null;
  readonly assets: readonly Asset[];
}
interface Asset {
  readonly name: string;
  readonly size: number;
  readonly browser_download_url: string;
}
export interface Film extends Asset {
  readonly release: string;
}

/** Each film from the newest release that has it: a small repair is released without new films. */
export function newestFilms(releases: readonly Release[]): Film[] {
  const films = new Map<string, Film>();
  releases
    .filter(({ draft, prerelease }) => !draft && !prerelease)
    .sort((a, b) => (b.published_at ?? '').localeCompare(a.published_at ?? ''))
    .flatMap(({ tag_name, assets }) => assets.map((asset) => ({ ...asset, release: tag_name })))
    .filter(({ name }) => /^[\w-]+\.mp4$/.test(name))
    .forEach((film) => films.has(film.name) || films.set(film.name, film));
  return [...films.values()];
}

const TRIES = 3;

interface Request {
  readonly pause: number;
  readonly size?: number;
  readonly headers?: Readonly<Record<string, string>>;
}

async function load(url: string, { pause, size, headers = {} }: Request): Promise<Buffer> {
  for (let left = TRIES - 1; ; left--) {
    try {
      const answer = await fetch(url, { headers, signal: AbortSignal.timeout(120_000) });
      if (!answer.ok) throw new Error(`the server answered ${answer.status}`);
      const bytes = Buffer.from(await answer.arrayBuffer());
      if (size !== undefined && bytes.length !== size)
        throw new Error(`${bytes.length} bytes came instead of ${size}`);
      return bytes;
    } catch (error) {
      if (left === 0) throw error;
      await new Promise((later) => setTimeout(later, pause));
    }
  }
}

/** Returns what to write into the protocol, line by line. GitHub shows `::warning::` on the run. */
export async function bring(
  repository: string,
  folder: string,
  { api = 'https://api.github.com', pause = 5000, token = '' } = {},
): Promise<string[]> {
  // Without a name GitHub answers only 60 times an hour, and its machines share their addresses.
  // Only the list needs the name. The films themselves lie on another server.
  const headers = token ? { authorization: `Bearer ${token}` } : undefined;
  const words = (error: unknown): string => (error instanceof Error ? error.message : `${error}`);
  let films: Film[];
  try {
    const list = await load(`${api}/repos/${repository}/releases?per_page=100`, { pause, headers });
    films = newestFilms(JSON.parse(list.toString()) as Release[]);
  } catch (error) {
    return [
      `::warning::The page has no films, because the releases cannot be read: ${words(error)}`,
    ];
  }
  if (films.length === 0) return ['No release has a film yet.'];
  mkdirSync(folder, { recursive: true });
  return Promise.all(
    films.map(async ({ name, size, release, browser_download_url: url }) => {
      try {
        writeFileSync(join(folder, name), await load(url, { pause, size }));
        return `${name} from ${release}: ${(size / 1e6).toFixed(1)} MB`;
      } catch (error) {
        return `::warning::${name} from ${release} is missing on the page: ${words(error)}`;
      }
    }),
  );
}

if (import.meta.main) {
  const [repository, folder] = process.argv.slice(2);
  if (!repository || !folder)
    throw new Error('Usage: node tools/films/bring.ts <owner/name> <folder>');
  const token = process.env.GITHUB_TOKEN;
  for (const line of await bring(repository, folder, { token })) console.log(line);
}
