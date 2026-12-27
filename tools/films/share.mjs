/**
 * Makes the versions that people see. GitHub removes autoplay from a video but plays an animated WebP,
 * so the README shows a small loop that leads to the whole film on the site.
 * Usage: node tools/films/share.mjs <film>... (all of them without a name)
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { runnerImport } from 'vite';

const options = { configFile: false, logLevel: 'error' };
const { module } = await runnerImport('./tools/films/films.ts', options);
const { SHOWN, secondsOf } = module;

const OUT = resolve(process.env.FILMS ?? 'dist-films');
const SITE = join(OUT, 'site');
const DOCS = resolve(process.env.MEDIA ?? 'docs/media');

function ffmpeg(...args) {
  const { status } = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' });
  if (status !== 0) throw new Error('ffmpeg stopped');
}
const megabytes = (file) => statSync(file).size / 1e6;
const size = (file) => `${file}: ${megabytes(file).toFixed(1)} MB`;

for (const folder of [SITE, DOCS]) mkdirSync(folder, { recursive: true });
const names = process.argv.slice(2);
for (const film of names.length ? names : Object.keys(SHOWN)) {
  const { width, loop, site, link } = SHOWN[film];
  const { part, still } = secondsOf(film);
  const from = [join(OUT, `${film}.mp4`), join(OUT, 'takes', `${film}.mp4`)].find(existsSync);
  if (!from) throw new Error(`${film} is missing: run shoot.mjs and cut.mjs first`);
  const small = `scale=${width}:-2:flags=lanczos`;
  // A film with much movement gets heavier. Then its pictures get a little simpler, not fewer.
  for (let q = loop?.quality; loop; q -= 6) {
    const file = join(DOCS, `${film}.webp`);
    const cut = part ? ['-ss', String(part[0]), '-t', String(part[1])] : [];
    const packer = loop.whole ? ['libwebp', '-compression_level', 6] : ['libwebp_anim'];
    const webp = ['-c:v', ...packer, '-quality', q, '-loop', 0];
    ffmpeg(...cut, '-i', from, '-vf', small, ...webp.map(String), '-an', file);
    console.log(size(file), `with quality ${q}`);
    if (megabytes(file) <= loop.most) break;
    if (q < 16) throw new Error(`${film} does not fit into ${loop.most} MB: make its loop shorter`);
  }
  const at = [still < 0 ? '-sseof' : '-ss', String(still)];
  // A rough draft keeps its hands off the picture that people get.
  const picture = link && !process.env.MEDIA ? resolve(link) : join(DOCS, `${film}.jpg`);
  // A little less of the windows above, and all of the wheels below.
  const wide = 'crop=iw:iw*630/1200:0:ih-oh,scale=1200:630:flags=lanczos';
  const shape = link ? wide : small;
  ffmpeg(
    ...at,
    '-i',
    from,
    '-frames:v',
    '1',
    '-vf',
    `${shape},format=yuvj420p`,
    '-q:v',
    '3',
    picture,
  );
  console.log(size(picture));
  if (!site) continue;
  const whole = join(SITE, `${film}.mp4`);
  const x264 = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-pix_fmt', 'yuv420p'];
  ffmpeg('-i', from, ...x264, '-c:a', 'copy', '-movflags', '+faststart', whole);
  console.log(size(whole));
}
