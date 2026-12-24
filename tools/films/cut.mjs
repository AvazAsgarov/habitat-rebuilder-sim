/**
 * Cuts films out of the takes: puts takes, fonts and look beside the edit and lets HyperFrames render
 * it. Usage: node tools/films/cut.mjs <film>... (all of them without a name)
 */
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  cpSync,
  linkSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const HYPERFRAMES = 'hyperframes@0.10.43';
const OUT = resolve(process.env.FILMS ?? 'dist-films');
const HERE = import.meta.dirname;
const FONTS = [
  '@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2',
  '@fontsource/barlow/files/barlow-latin-600-normal.woff2',
];

/** No usage reports to anybody, and no changes to the tools of whoever runs this. */
const env = {
  ...process.env,
  ...{ HYPERFRAMES_NO_TELEMETRY: '1', DO_NOT_TRACK: '1' },
  ...{ HYPERFRAMES_SKIP_SKILLS: '1', HYPERFRAMES_NO_UPDATE_CHECK: '1' },
};

const all = readdirSync(join(HERE, 'edit'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map(({ name }) => name);
const names = process.argv.slice(2);
for (const film of names.length ? names : all) {
  const work = join(OUT, 'edit', film);
  const assets = join(work, 'assets');
  rmSync(work, { recursive: true, force: true });
  cpSync(join(HERE, 'edit', film), work, { recursive: true });
  mkdirSync(join(assets, 'fonts'), { recursive: true });
  mkdirSync(join(assets, 'takes'));
  for (const part of ['look.css', 'tape.js'])
    copyFileSync(join(HERE, 'edit', part), join(assets, part));
  for (const font of FONTS) {
    copyFileSync(resolve('node_modules', font), join(assets, 'fonts', font.split('/').pop()));
  }
  const page = readFileSync(join(work, 'index.html'), 'utf8');
  for (const [, take] of page.matchAll(/assets\/takes\/([\w-]+\.(?:mp4|js))/g)) {
    linkSync(join(OUT, 'takes', take), join(assets, 'takes', take));
  }
  const file = join(OUT, `${film}.mp4`);
  mkdirSync(dirname(file), { recursive: true });
  const options = process.env.DRAFT ? ['--quality', 'draft'] : ['--crf', '14'];
  const { status } = spawnSync(
    'npx',
    ['--yes', HYPERFRAMES, 'render', '--fps', '60', ...options, '--workers', '1', '--output', file],
    { cwd: work, env, stdio: 'inherit', shell: process.platform === 'win32' },
  );
  if (status !== 0) throw new Error(`${film} was not cut`);
}
