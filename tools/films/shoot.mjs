/**
 * Films takes in a real Chrome, picture by picture, and stores them as videos that are nearly without
 * loss. Usage: node tools/films/shoot.mjs <take>... (all of them without a name)
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const FPS = 60;
const OUT = `${process.env.FILMS ?? 'dist-films'}/takes`;
const [width, height] = (process.env.SIZE ?? '1920x1080').split('x').map(Number);
/** For a quick look: only every so many pictures, and fewer exposures for each. */
const EVERY = Number(process.env.EVERY ?? 1);
const EXPOSURES = Number(process.env.EXPOSURES ?? 0);
const LIMIT = Number(process.env.LIMIT ?? 3600);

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
    args: ['--ignore-gpu-blocklist', '--use-angle=d3d11', '--force-color-profile=srgb'],
  });
  const page = await browser.newPage({ viewport: { width, height } });
  page.setDefaultTimeout(LIMIT * 1000);
  page.on('pageerror', (error) => console.error('PAGE', error.message));
  page.on('console', (line) => line.type() === 'error' && console.error('CONSOLE', line.text()));
  await page.goto(`${server.resolvedUrls.local[0]}tools/films/stage/`);
  for (let i = 0; (await page.title()) !== 'ready'; i++) {
    if (i > 600) throw new Error('The stage did not open');
    await new Promise((later) => setTimeout(later, 200));
  }
  const names = process.argv.slice(2);
  for (const name of names.length ? names : await page.evaluate(() => window.film.names)) {
    const began = Date.now();
    const { pictures, display, hasWords } = await page.evaluate(
      (take) => window.film.begin(...take),
      [name, EXPOSURES, EVERY > 1],
    );
    const file = `${OUT}/${name}.mp4`;
    video = film(`${file}.part.mp4`);
    for (let i = 0; i < pictures; i++) {
      const wanted = i % EVERY === 0;
      await page.evaluate(
        ([keep, send]) => (window.film.next(keep), send && window.film.send()),
        [wanted, wanted && !display],
      );
      if (wanted && display) await video.add(await page.screenshot({ type: 'jpeg', quality: 100 }));
      if (i % 60 === 59)
        console.log(
          `${name} ${i + 1}/${pictures}`,
          await page.evaluate(() => JSON.stringify(window.film.where())),
        );
    }
    await video.end();
    renameSync(`${file}.part.mp4`, file);
    if (hasWords) {
      const notes = await page.evaluate(() => JSON.stringify(window.film.notes()));
      writeFileSync(`${OUT}/${name}.js`, `const NOTES = ${notes};\n`);
    }
    console.log(`${file}: ${pictures} pictures in ${Math.round((Date.now() - began) / 1000)} s`);
  }
} finally {
  await close();
}
process.exit();
