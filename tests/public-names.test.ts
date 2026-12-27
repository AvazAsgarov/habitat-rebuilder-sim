/**
 * A name is public only when another file needs it. So whoever changes a file sees what others rely
 * on. An index.ts lists what it passes on: `export *` would hide which of the names somebody needs.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const filesIn = (folder: string, end: string): string[] =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith(end))
    .map((file) => join(folder, file));

const files = ['src', 'tests', 'tools'].flatMap((folder) => filesIn(folder, '.ts'));
const texts = new Map(
  [...files, 'vite.config.ts', 'vitest.config.ts'].map((file) => [
    file,
    readFileSync(file, 'utf8'),
  ]),
);
/** `one as other`: what the other file calls it, and what it is called from here on. */
const namesIn = (list: string): [before: string, after: string][] =>
  [...list.matchAll(/(?:type )?(\w+)(?: as (\w+))?/g)].map(([, name, as]) => [name!, as ?? name!]);

/** What the scripts need. They load a file of the tools by its path, as `module`. */
const scripted = new Set(
  filesIn('tools', '.mjs').flatMap((file) => {
    const text = readFileSync(file, 'utf8');
    const lists = [...text.matchAll(/\{([^{}]*)\} = /g)].flatMap(([, list]) => namesIn(list!));
    const single = [...text.matchAll(/\bmodule\.(\w+)/g)].map(([, name]) => name!);
    return [...lists.map(([name]) => name), ...single];
  }),
);

function resolve(from: string, path: string): string {
  const at = join(from, '..', path);
  return [at, `${at}.ts`, join(at, 'index.ts')].find((file) => texts.has(file)) ?? at;
}

/** Every name that some file takes from another one, with the file that has it. */
const used = new Set<string>();
for (const [file, text] of texts) {
  const lists = text.matchAll(/\{([^{}]*)\}(?: from | = await import\()'(\.[^']*)'/g);
  for (const [, list, path] of lists)
    for (const [name] of namesIn(list!)) used.add(`${resolve(file, path!)}: ${name}`);
  const whole = text.matchAll(/(?:\* as|const) (\w+)(?: from | = await import\()'(\.[^']*)'/g);
  for (const [, as, path] of whole)
    for (const [, name] of text.matchAll(new RegExp(`\\b${as}\\.(\\w+)`, 'g')))
      used.add(`${resolve(file, path!)}: ${name}`);
}

function publicNames(text: string): string[] {
  const own = text.matchAll(
    /^export (?:async |abstract )?(?:const|let|function\*?|class|type|interface) (\w+)/gm,
  );
  const passedOn = text.matchAll(/^export (?:type )?\{([^{}]*)\} from/gm);
  return [
    ...[...own].map(([, name]) => name!),
    ...[...passedOn].flatMap(([, list]) => namesIn(list!).map(([, name]) => name)),
  ];
}

test('every public name has a user in another file', () => {
  const alone = files.flatMap((file) =>
    publicNames(texts.get(file)!)
      .filter((name) => !used.has(`${file}: ${name}`))
      .filter((name) => !file.startsWith('tools') || !scripted.has(name))
      .map((name) => `${file}: ${name}`),
  );
  expect(alone, 'take away the word "export", or the name from its index.ts').toEqual([]);
});
