/** Every link between our documents and into the code has to lead somewhere, also after a move. */
import { readdirSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { expect, test } from 'vitest';

const NOT_OURS = ['.git', 'node_modules', 'dist', 'private', 'test-results', 'playwright-report'];

/** All files and folders, with their exact upper and lower case: GitHub is strict about it. */
const paths = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true })
    .filter(({ name }) => !NOT_OURS.includes(name))
    .flatMap((entry) => {
      const path = posix.join(folder, entry.name);
      return entry.isDirectory() ? [path, ...paths(path)] : [path];
    });
const known = new Set(paths('.'));
const documents = [...known].filter((path) => path.endsWith('.md'));
const forms = [...known].filter((path) => /^\.github\/.*\.yml$/.test(path));

const withoutCode = (text: string): string => text.replace(/^```[^]*?^```/gm, '');

/** The anchors that GitHub gives to the headings of a document. */
function anchors(path: string): Set<string> {
  const found = new Set<string>();
  for (const [, heading] of withoutCode(readFileSync(path, 'utf8')).matchAll(/^#+ (.+)$/gm)) {
    const name = heading!
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\p{M}_ -]/gu, '')
      .replaceAll(' ', '-');
    let anchor = name;
    for (let count = 1; found.has(anchor); count++) anchor = `${name}-${count}`;
    found.add(anchor);
  }
  return found;
}

/** Links into this repository: relative ones, and full addresses of files on GitHub. */
function linksIn(path: string): { link: string; target: string; anchor?: string }[] {
  const text = withoutCode(readFileSync(path, 'utf8'));
  const relative = [
    ...text.matchAll(/\]\(<?([^)>\s]+)>?\)/g),
    ...text.matchAll(/ (?:href|src)="([^"]+)"/g),
  ]
    .map((match) => match[1]!)
    .filter((link) => !/^[a-z]+:/.test(link));
  const onGitHub = text.matchAll(
    /github\.com\/AvazAsgarov\/habitat-rebuilder-sim\/(?:blob|tree)\/main\/([^\s)"'>]+)/g,
  );
  const at = (link: string, folder: string) => {
    const [file, anchor] = link.split('#') as [string, string?];
    const target = file ? posix.join(folder, file).replace(/\/$/, '') : path;
    return { link, target, anchor };
  };
  return [
    ...relative.map((link) => at(link, posix.dirname(path))),
    ...Array.from(onGitHub, (match) => at(match[1]!, '.')),
  ];
}

test.each([...documents, ...forms])('every link in %s leads somewhere', (path) => {
  const broken = linksIn(path).filter(
    ({ target, anchor }) => !known.has(target) || (anchor && !anchors(target).has(anchor)),
  );
  expect(broken.map(({ link }) => link)).toEqual([]);
});

test('the list of documents leaves none out', () => {
  const listed = linksIn('docs/README.md').map(({ target }) => target);
  const isListed = (path: string): boolean =>
    listed.some((target) => path === target || path.startsWith(`${target}/`));
  const all = documents.filter((path) => path.startsWith('docs/') && path !== 'docs/README.md');
  expect(all.filter((path) => !isListed(path))).toEqual([]);
});
