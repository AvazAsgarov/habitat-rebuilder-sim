/**
 * `npm run films`: plans the matches, films every take, cuts the films and makes the loops, one film
 * after the other in the order of films.ts or of the command. Several browsers film side by side. When
 * something stops it, the same command goes on where it was, and a film that was done stays done.
 * Usage: npm run films [-- <film>...]   LANES=2 says how many browsers.
 */
import { spawn, spawnSync } from 'node:child_process';
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { runnerImport } from 'vite';
import { sourceOf } from './source.ts';

const options = { configFile: false, logLevel: 'error' };
const { module } = await runnerImport('./tools/films/films.ts', options);
const { SHOWN, CUTS, takesOf } = module;
const { CUT_OFF } = (await runnerImport('./tools/films/inside.ts', options)).module;

const OUT = resolve(process.env.FILMS ?? 'dist-films');
const TAKES = join(OUT, 'takes');
const LANES = Number(process.env.LANES ?? 2);
const PORT = Number(process.env.PORT ?? 4185);
const [width, height] = (process.env.SIZE ?? '1920x1080').split('x').map(Number);
const stamp = JSON.stringify({
  ...{ source: sourceOf(), width, height },
  ...{ EVERY: Number(process.env.EVERY ?? 1), EXPOSURES: Number(process.env.EXPOSURES ?? 0) },
});
const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : null);
const about = (take) => JSON.parse(read(join(TAKES, `${fileOf(take)}.json`)) ?? '{}');
const isDone = (take) => JSON.stringify(about(take).made) === stamp;
/** The parts of a take go when the take is whole, so nobody films one of them again. */
const isFilmed = (name) => isDone(name) || isDone(name.split('@')[0]);
/** `first-tree@2/3` lies in first-tree.2of3.mp4. */
const fileOf = (take) => `${take.replace(/@(\d+)\/(\d+)/, '.$1of$2')}.mp4`;

const began = Date.now();
const say = (text) =>
  console.log(`${((Date.now() - began) / 60_000).toFixed(1).padStart(5)} min  ${text}`);

function run(...args) {
  const { status } = spawnSync(process.execPath, args, { stdio: 'inherit' });
  if (status !== 0) throw new Error(`Stopped at: ${args.join(' ')}`);
}

const running = new Set();
/** Nobody waits an hour for a film with words that the picture cuts off: everything stops at once. */
function halt(fault) {
  for (const child of running) child.kill();
  console.error(fault);
  process.exit(1);
}

/** A step beside others. What it says goes into a file of its own, and only what matters is shown. */
function aside(name, [script, ...args], env = {}) {
  const log = createWriteStream(join(OUT, `${name}.log`), { flags: 'a' });
  const child = spawn(process.execPath, [`tools/films/${script}.mjs`, ...args], {
    env: { ...process.env, ...env },
  });
  running.add(child);
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', (text) => {
      log.write(text);
      for (const line of String(text).split('\n')) {
        if (/ pictures in | MB|PAGE|Error/.test(line)) say(`${name}: ${line.trim()}`);
        if (line.includes(`Error: ${CUT_OFF}`)) halt(line.slice(line.indexOf(CUT_OFF)));
      }
    });
  }
  return new Promise((done) =>
    child.on('close', (status) => {
      running.delete(child);
      done(status);
    }),
  );
}
const shoot = (takes, lane) =>
  aside(`lane-${lane}`, ['shoot', ...takes], {
    PORT: PORT + lane,
    VITE_CACHE: join(OUT, `vite-${lane}`),
  });

const films = process.argv.slice(2);
if (films.length === 0) films.push(...Object.keys(SHOWN));
const needs = films.map(takesOf);
const takes = [...new Set(needs.flat())];
mkdirSync(TAKES, { recursive: true });

const PLAN = join(OUT, 'plan.json');
if (JSON.parse(read(PLAN) ?? '{}').source !== sourceOf()) {
  say('plays the matches ahead');
  run('tools/films/plan.mjs');
}
const plan = JSON.parse(read(PLAN));

/** Which film needs this take first. */
const turnOf = (take) => needs.findIndex((all) => all.includes(take));
/**
 * Takes of one film from the same match stay together, in its order, so that nobody plays it twice.
 * A take that is longer than the share of one lane is filmed in parts. After a break they are the
 * same parts.
 */
const needed = Object.keys(plan.work).filter((take) => takes.includes(take));
const wanted = needed.filter((take) => !isDone(take));
const workOf = (names) => names.reduce((sum, take) => sum + plan.work[take], 0);
const groups = new Map();
const parted = [];
for (const take of wanted) {
  const parts = Math.min(8, Math.ceil(plan.work[take] / (workOf(needed) / LANES / 2)));
  if (LANES > 1 && parts > 1 && plan.work[take] > 10_000) {
    const names = Array.from({ length: parts }, (_, i) => `${take}@${i + 1}/${parts}`);
    parted.push({ take, names });
    const part = { turn: turnOf(take), work: plan.work[take] / parts };
    for (const name of names) groups.set(name, { ...part, takes: [name] });
    continue;
  }
  const turn = turnOf(take);
  const match = JSON.stringify([turn, plan.takes[take]?.game ?? take]);
  const group = groups.get(match) ?? { turn, takes: [], work: 0 };
  group.takes.push(take);
  group.work += plan.work[take];
  groups.set(match, group);
}
const queue = [...groups.values()].sort((a, b) => a.turn - b.turn || b.work - a.work);
say(`films ${wanted.length} takes, ${workOf(wanted)} exposures, with ${LANES} browsers`);

/** Puts the parts of a take together, once all of them are there, and makes room again. */
function assemble() {
  for (const { take, names } of parted) {
    if (isDone(take) || !names.every(isDone)) continue;
    const list = join(TAKES, `${take}.txt`);
    writeFileSync(list, names.map((name) => `file '${fileOf(name)}'\n`).join(''));
    const from = ['-v', 'error', '-y', '-f', 'concat', '-i', list];
    const { status } = spawnSync('ffmpeg', [...from, '-c', 'copy', join(TAKES, fileOf(take))]);
    if (status !== 0) continue;
    const notes = names.flatMap((name) => about(name).notes);
    const whole = JSON.stringify({ made: JSON.parse(stamp), notes });
    writeFileSync(join(TAKES, `${fileOf(take)}.json`), whole);
    for (const name of names)
      for (const end of ['', '.json']) rmSync(join(TAKES, fileOf(name) + end), { force: true });
  }
}

/** Films that were finished with the same takes and the same cuts stay as they are after a break. */
const FINISHED = join(OUT, 'finished.json');
const finished = JSON.parse(read(FINISHED) ?? '{}');
const cuts = `${stamp} ${sourceOf('cuts')}`;
const begun = new Set(films.filter((film) => finished[film] === cuts));
for (const film of begun) say(`${film} is done already`);
const failed = [];

/** Cuts and shares every film whose takes are all there. The lane that filmed the last one does it. */
async function finish() {
  assemble();
  for (const [i, film] of films.entries()) {
    if (begun.has(film) || !needs[i].every(isDone)) continue;
    begun.add(film);
    const steps = CUTS.includes(film) ? ['cut', 'share'] : ['share'];
    let status = 0;
    for (const step of steps) status ||= await aside(`${step}-${film}`, [step, film]);
    if (status !== 0) {
      failed.push(film);
      continue;
    }
    finished[film] = cuts;
    writeFileSync(FINISHED, JSON.stringify(finished));
    say(`${film} is done`);
  }
}

async function work(lane) {
  await finish();
  for (let job = queue.shift(); job; job = queue.shift()) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const missing = job.takes.filter((take) => !isFilmed(take));
      if (missing.length > 0) await shoot(missing, lane);
    }
    await finish();
  }
}
await Promise.all(Array.from({ length: LANES }, (_, i) => work(i + 1)));

const missing = wanted.filter((take) => !isDone(take));
if (missing.length > 0)
  throw new Error(`Not filmed: ${missing.join(', ')}. Run this again, it goes on from here.`);
if (failed.length > 0)
  throw new Error(`Not finished: ${failed.join(', ')}. See the logs in ${OUT}`);
say('done');
