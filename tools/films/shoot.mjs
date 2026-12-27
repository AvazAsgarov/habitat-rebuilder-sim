/**
 * Films takes in a real Chrome, picture by picture, and stores them as videos that are nearly without
 * loss. Usage: node tools/films/shoot.mjs <take>... (all of them without a name)
 * `first-tree@2/3` films the second of three parts, so that several browsers can share a long take.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { sourceOf } from './source.ts';

const FPS = 60;
const FOLDER = process.env.FILMS ?? 'dist-films';
const OUT = `${FOLDER}/takes`;
const [width, height] = (process.env.SIZE ?? '1920x1080').split('x').map(Number);
/** A small film shows the same page with fewer pixels, so that a quick look shows the real film. */
const PAGE = { width: 1920, height: 1080 };
if (width / height !== PAGE.width / PAGE.height) throw new Error('A film is 16:9, like 960x540');
/** For a quick look: only every so many pictures, and fewer exposures for each. */
const EVERY = Number(process.env.EVERY ?? 1);
const EXPOSURES = Number(process.env.EXPOSURES ?? 0);
const LIMIT = Number(process.env.LIMIT ?? 3 * 3600);
/** So many pictures before a part are drawn but not kept: dust, labels and shadows find their places. */
const RUN_IN = 90;

/** Which match each take shows and when it begins. An old plan is of no use for new code. */
const PLAN = `${FOLDER}/plan.json`;
const plan = existsSync(PLAN) ? JSON.parse(readFileSync(PLAN, 'utf8')) : null;
const source = sourceOf();
const isPlanned = plan?.source === source;
if (!isPlanned && EVERY === 1)
  throw new Error('The matches are not planned for this code: node tools/films/plan.mjs');

/** Takes JPEG pictures one after the other and writes a video in which every picture is a key picture. */
function film(file) {
  const colors = 'in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709';
  const tags = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];
  const process = spawn(
    'ffmpeg',
    [
      ...[
        '-v',
        'error',
        '-y',
        '-f',
        'image2pipe',
        '-c:v',
        'mjpeg',
        '-framerate',
        String(FPS / EVERY),
      ],
      ...['-i', '-', '-vf', `scale=${colors}:flags=accurate_rnd+full_chroma_int,format=yuv420p`],
      ...['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '8', '-g', '1', ...tags],
      ...['-movflags', '+faststart', file],
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  return {
    async add(picture) {
      if (!process.stdin.write(picture)) await once(process.stdin, 'drain');
    },
    async end() {
      process.stdin.end();
      const [code] = await once(process, 'close');
      if (code !== 0) throw new Error(`ffmpeg stopped with ${code}`);
    },
  };
}

/** The head that makes a file out of the samples: 48000 pairs of 16 bits a second. */
function waveOf(samples) {
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + samples.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(2, 22);
  head.writeUInt32LE(48_000, 24);
  head.writeUInt32LE(4 * 48_000, 28);
  head.writeUInt16LE(4, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(samples.length, 40);
  return Buffer.concat([head, samples]);
}

let video = null;
const postbox = {
  name: 'postbox',
  configureServer(server) {
    server.middlewares.use('/picture', (request, answer) => {
      const parts = [];
      request.on('data', (part) => parts.push(part));
      request.on('end', () =>
        video.add(Buffer.concat(parts)).then(
          () => answer.end(),
          (error) => answer.writeHead(500).end(String(error)),
        ),
      );
    });
  },
};

mkdirSync(OUT, { recursive: true });
const server = await createServer({
  logLevel: 'error',
  server: { port: Number(process.env.PORT ?? 4185), strictPort: true, hmr: false, watch: null },
  cacheDir: process.env.VITE_CACHE,
  plugins: [postbox],
});
let browser;
const close = async () => {
  await browser?.close();
  await server.close();
};
setTimeout(() => {
  console.error(`Stopped after ${LIMIT} seconds`);
  void close().finally(() => process.exit(1));
}, LIMIT * 1000).unref();

try {
  await server.listen();
  browser = await chromium.launch({
    channel: 'chrome',
    args: [
      ...['--ignore-gpu-blocklist', '--force-color-profile=srgb'],
      // A machine at GitHub has no graphics card. It draws a rough film all the same, but slowly.
      process.platform === 'win32' ? '--use-angle=d3d11' : '--enable-unsafe-swiftshader',
    ],
  });
  const page = await browser.newPage({
    viewport: PAGE,
    deviceScaleFactor: width / PAGE.width,
  });
  page.setDefaultTimeout(LIMIT * 1000);
  page.on('pageerror', (error) => console.error('PAGE', error.message));
  page.on('console', (line) => line.type() === 'error' && console.error('CONSOLE', line.text()));
  await page.goto(`${server.resolvedUrls.local[0]}tools/films/stage/`);
  for (let i = 0; (await page.title()) !== 'ready'; i++) {
    if (i > 600) throw new Error('The stage did not open');
    await new Promise((later) => setTimeout(later, 200));
  }
  const names = process.argv.slice(2);
  for (const wanted of names.length ? names : await page.evaluate(() => window.film.names)) {
    const began = Date.now();
    const [, name, part, parts] = /^([^@]+)(?:@(\d+)\/(\d+))?$/.exec(wanted);
    const { pictures, display, hasWords } = await page.evaluate(
      (take) => window.film.begin(...take),
      [name, EXPOSURES, (isPlanned && plan.takes[name]) || null, (isPlanned && plan.lab) || []],
    );
    const [first, end] = part
      ? [part - 1, part].map((n) => Math.round((pictures * n) / parts / EVERY) * EVERY)
      : [0, pictures];
    const file = `${OUT}/${name}${part ? `.${part}of${parts}` : ''}.mp4`;
    video = film(`${file}.part.mp4`);
    const skipped = Math.max(0, first - RUN_IN);
    await page.evaluate((n) => {
      for (let i = 0; i < n; i++) window.film.next(false, false);
    }, skipped);
    for (let i = skipped; i < end; i++) {
      const isKept = i % EVERY === 0;
      const isSent = isKept && i >= first;
      await page.evaluate(
        ([keep, send]) => (window.film.next(keep), send && window.film.send()),
        [isKept, isSent && !display],
      );
      if (isSent && display) await video.add(await page.screenshot({ type: 'jpeg', quality: 100 }));
      if (i % 60 === 59)
        console.log(
          `${wanted} ${i + 1}/${end}`,
          await page.evaluate(() => JSON.stringify(window.film.where())),
        );
    }
    await video.end();
    renameSync(`${file}.part.mp4`, file);
    // Whoever films again leaves out the takes that are as they have to be. The words of a film need
    // the notes, and each part has its own.
    const all = hasWords ? await page.evaluate(() => window.film.notes()) : [];
    const notes = all.filter(({ at }) => at >= first / 60 && at < end / 60);
    // The last part has played the take from its beginning, so it knows the whole sound.
    const sound = end === pictures ? await page.evaluate(() => window.film.sound()) : null;
    if (sound) writeFileSync(`${OUT}/${name}.wav`, waveOf(Buffer.from(sound, 'base64')));
    const made = { source, width, height, EVERY, EXPOSURES };
    writeFileSync(`${file}.json`, JSON.stringify({ made, notes }));
    console.log(`${file}: ${end - first} pictures in ${Math.round((Date.now() - began) / 1000)} s`);
  }
} finally {
  await close();
}
process.exit();
