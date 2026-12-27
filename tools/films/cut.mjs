/**
 * Cuts films out of the takes: puts takes, fonts and look beside the edit and lets HyperFrames render
 * it. Usage: node tools/films/cut.mjs <film>... (all of them without a name)
 * With LOOK=1.5,8,20 it only takes single pictures at these seconds, to see the words in place.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, linkSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { runnerImport } from 'vite';
import { mix } from './mix.mjs';

const options = { configFile: false, logLevel: 'error' };
const { module } = await runnerImport('./tools/films/films.ts', options);
const { CUTS, pageFor } = module;
const { CUT_OFF, watcher } = (await runnerImport('./tools/films/inside.ts', options)).module;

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
  // Otherwise it keeps every single picture, which are gigabytes, for a next time that never comes.
  HYPERFRAMES_EXTRACT_CACHE_DIR: 'off',
};

function hyperframes(cwd, ...order) {
  // Otherwise a check leaves a helper behind that holds the folder for five minutes
  const calm = order[0] === 'check' ? { CI: '1' } : {};
  const { status } = spawnSync('npx', ['--yes', HYPERFRAMES, ...order], {
    ...{ cwd, env: { ...env, ...calm }, stdio: 'inherit', shell: process.platform === 'win32' },
  });
  if (status !== 0) throw new Error(`HyperFrames stopped at: ${order[0]} ${cwd}`);
}

/** Some takes last as long as something takes in the match, so the page asks for their length. */
function secondsOf(take) {
  const show = ['-show_entries', 'format=duration', '-of', 'csv=p=0'];
  const file = join(OUT, 'takes', `${take}.mp4`);
  return Number(spawnSync('ffprobe', ['-v', 'error', ...show, file], { encoding: 'utf8' }).stdout);
}

/** Looks at the words of the whole film, ten times a second, before anybody waits for the pictures. */
async function lookInside(film, work) {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    // The pictures do not matter here.
    await page.route('**/*.mp4', (request) => request.abort());
    await page.addInitScript(`window.__timelines = {}; window.cutOff = (${watcher})();`);
    await page.goto(pathToFileURL(join(work, 'index.html')).href);
    await page.evaluate(() => document.fonts.ready);
    const fault = await page.evaluate(() => {
      const clips = [...document.querySelectorAll('.clip')].map((clip) => {
        const from = Number(clip.dataset.start);
        return { clip, from, to: from + Number(clip.dataset.duration) };
      });
      const words = window.__timelines.main;
      const end = Math.max(...clips.map(({ to }) => to));
      for (let t = 0; t < end; t += 0.1) {
        words.seek(t);
        const isOn = ({ from, to }) => from <= t && t < to;
        for (const each of clips) each.clip.style.visibility = isOn(each) ? 'visible' : 'hidden';
        const found = window.cutOff(t);
        const shot = clips.find((each) => each.clip.matches('video') && isOn(each));
        if (found) return `in the shot ${shot?.clip.id} at ${t.toFixed(1)} s, ${found}`;
      }
      return null;
    });
    if (fault) throw new Error(`${CUT_OFF}: ${film}, ${fault}`);
  } finally {
    await browser.close();
  }
}

const names = process.argv.slice(2);
for (const film of names.length ? names : CUTS) {
  const work = join(OUT, 'edit', film);
  const assets = join(work, 'assets');
  rmSync(work, { recursive: true, force: true });
  mkdirSync(join(assets, 'fonts'), { recursive: true });
  mkdirSync(join(assets, 'takes'));
  for (const part of ['look.css', 'tape.js'])
    copyFileSync(join(HERE, 'edit', part), join(assets, part));
  for (const font of FONTS) {
    copyFileSync(resolve('node_modules', font), join(assets, 'fonts', font.split('/').pop()));
  }
  const [file, silent] = [`${film}.mp4`, `${film}.silent.mp4`].map((name) => join(OUT, name));
  const page = pageFor(film).replace(
    /"([\d.]+) \+ length of ([\w-]+)"/g,
    (_, before, take) => `"${(Number(before) + secondsOf(take)).toFixed(3)}"`,
  );
  writeFileSync(join(work, 'index.html'), page);
  // A film may show two pieces of one take.
  const wanted = [...page.matchAll(/assets\/takes\/([\w-]+\.(?:mp4|js))/g)].map(([, name]) => name);
  for (const take of new Set(wanted)) {
    const [from, to] = [join(OUT, 'takes', take), join(assets, 'takes', take)];
    if (take.endsWith('.mp4')) linkSync(from, to);
    else {
      const { notes } = JSON.parse(readFileSync(from.replace(/js$/, 'mp4.json'), 'utf8'));
      writeFileSync(to, `const NOTES = ${JSON.stringify(notes)};\n`);
    }
  }
  const { LOOK } = process.env;
  const order = LOOK
    ? ['snapshot', '--at', LOOK, '--no-end', '--output', join(OUT, 'looks', film)]
    : ['render', '--fps', '60', '--crf', '14', '--workers', '2', '--output', silent];
  await lookInside(film, work);
  // A script with an error would leave a film without words, and the render says nothing about it
  hyperframes(work, 'check', '--no-contrast', '--no-craft', '--samples', '4');
  hyperframes(work, ...order);
  if (LOOK) continue;
  mix(page, join(OUT, 'takes'), silent, file);
  rmSync(silent);
}
