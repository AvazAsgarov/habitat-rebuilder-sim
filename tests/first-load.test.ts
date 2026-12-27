/** Schools share a slow network, so what the page loads has a limit. All sizes are zipped, as sent. */
import { gzipSync } from 'node:zlib';
import { build, type Rolldown } from 'vite';
import { beforeAll, expect, test } from 'vitest';

const KB = 1000;
/** Before the menu can be used. */
const FIRST = 300 * KB;
/** What lies behind the menu until the field is there. */
const STILL = 15 * KB;
/** The whole game with everything in it, without films. */
const ALL = 3000 * KB;

let files: Map<string, string | Uint8Array>;
const zipped = (name: string): number => {
  const content = files.get(name)!;
  return /\.woff2?$/.test(name) ? content.length : gzipSync(content).length;
};
const sizeOf = (names: readonly string[]): number =>
  names.reduce((sum, name) => sum + zipped(name), 0);
const list = (names: readonly string[]): string =>
  names.map((name) => `${name}: ${Math.round(zipped(name) / KB)} kB`).join('\n');

beforeAll(async () => {
  const built = await build({ logLevel: 'silent', build: { write: false } });
  const { output } = built as Rolldown.RolldownOutput;
  files = new Map(
    output.map((file) => [file.fileName, file.type === 'chunk' ? file.code : file.source]),
  );
});

test('the menu comes with a small part of the page', () => {
  const page = String(files.get('index.html'));
  const named = [...page.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)].map(([, name]) => name!);
  const first = ['index.html', ...named];
  // The script, the styles and the four fonts of the menu.
  expect(first).toHaveLength(7);
  const help = `Load with import() what the menu does not need:\n${list(first)}`;
  expect(sizeOf(first), help).toBeLessThan(FIRST);
});

test('the still picture is there long before the field', () => {
  const still = [...files.keys()].filter((name) => /field-(blue|red)-[^/]+\.webp$/.test(name));
  expect(still).toHaveLength(2);
  for (const name of still) expect(files.get(name)!.length, name).toBeLessThan(STILL);
});

test('the whole game stays small', () => {
  // A browser that needs the old kind of font does not have WebGL 2.
  const all = [...files.keys()].filter((name) => !name.endsWith('.woff'));
  expect(sizeOf(all), list(all)).toBeLessThan(ALL);
});
