import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { bring, newestFilms } from './bring';

const release = (tag: string, day: number, films: Record<string, string>, more = {}) => ({
  tag_name: tag,
  draft: false,
  prerelease: false,
  published_at: `2027-01-${String(day).padStart(2, '0')}T10:00:00Z`,
  assets: Object.entries(films).map(([name, text]) => ({
    name,
    size: text.length,
    browser_download_url: `${api}/files/${tag}/${name}`,
  })),
  ...more,
});

let server: Server;
let api = '';
let folder = '';
/** What the server answers, by address. An answer that is missing is an error 404. */
let answers: Record<string, string>;
let asked: string[];
/** Who asked, by address. */
let names: Record<string, string | undefined>;
const say = (releases: readonly unknown[]): void => {
  answers['/repos/we/game/releases?per_page=100'] = JSON.stringify(releases);
};
const run = (token?: string): Promise<string[]> =>
  bring('we/game', join(folder, 'films'), { api, pause: 1, token });

beforeEach(async () => {
  [answers, asked, names] = [{}, [], {}];
  folder = mkdtempSync(join(tmpdir(), 'films-'));
  server = createServer(({ url = '', headers }, answer) => {
    asked.push(url);
    names[url] = headers.authorization;
    const text = answers[url];
    answer.writeHead(text === undefined ? 404 : 200).end(text);
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  api = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(() => {
  server.close();
  rmSync(folder, { recursive: true });
});

test('a page without any film is published as it is', async () => {
  say([release('v0.2.0', 1, {}), release('v0.1.0', 2, { 'notes.txt': 'hello' })]);
  expect(await run()).toEqual(['No release has a film yet.']);
  expect(existsSync(join(folder, 'films'))).toBe(false);
});

test('the films of a release lie on the page', async () => {
  say([release('v0.3.0', 5, { 'trailer.mp4': 'moving', 'first-tree.mp4': 'a tree' })]);
  answers['/files/v0.3.0/trailer.mp4'] = 'moving';
  answers['/files/v0.3.0/first-tree.mp4'] = 'a tree';
  expect(await run()).toHaveLength(2);
  expect(readFileSync(join(folder, 'films/trailer.mp4'), 'utf8')).toBe('moving');
  expect(readFileSync(join(folder, 'films/first-tree.mp4'), 'utf8')).toBe('a tree');
});

test('the list is asked for with a name, and the films without it', async () => {
  say([release('v0.3.0', 5, { 'trailer.mp4': 'moving' })]);
  answers['/files/v0.3.0/trailer.mp4'] = 'moving';
  await run('a pass');
  expect(names).toEqual({
    '/repos/we/game/releases?per_page=100': 'Bearer a pass',
    '/files/v0.3.0/trailer.mp4': undefined,
  });
});

test('each film comes from the newest release that has it', () => {
  const films = newestFilms([
    release('v0.3.0', 5, { 'trailer.mp4': 'old', 'first-tree.mp4': 'old' }),
    release('v0.4.1', 9, {}),
    release('v0.4.0', 8, { 'trailer.mp4': 'new' }),
    release('v0.5.0', 20, { 'trailer.mp4': 'secret' }, { draft: true, published_at: null }),
    release('v0.5.0-beta', 21, { 'trailer.mp4': 'half' }, { prerelease: true }),
  ]);
  const from = Object.fromEntries(films.map(({ name, release }) => [name, release]));
  expect(from).toEqual({ 'trailer.mp4': 'v0.4.0', 'first-tree.mp4': 'v0.3.0' });
});

test('a film that does not arrive whole is left out, and the run says so', async () => {
  say([release('v0.3.0', 5, { 'trailer.mp4': 'moving', 'first-tree.mp4': 'a tree' })]);
  answers['/files/v0.3.0/trailer.mp4'] = 'mov';
  answers['/files/v0.3.0/first-tree.mp4'] = 'a tree';
  const lines = await run();
  expect(lines.filter((line) => line.startsWith('::warning::'))).toEqual([
    '::warning::trailer.mp4 from v0.3.0 is missing on the page: 3 bytes came instead of 6',
  ]);
  expect(readdirSync(join(folder, 'films'))).toEqual(['first-tree.mp4']);
  expect(asked.filter((url) => url.endsWith('trailer.mp4'))).toHaveLength(3);
});

test('without the list of releases the page is published and the run says so', async () => {
  const lines = await run();
  expect(lines).toHaveLength(1);
  expect(lines[0]).toMatch(/^::warning::.*404/);
});
