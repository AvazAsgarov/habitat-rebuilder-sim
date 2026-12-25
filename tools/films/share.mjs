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
const { LOOPS, secondsOf } = module;

const OUT = resolve(process.env.FILMS ?? 'dist-films');
const SITE = join(OUT, 'site');
const DOCS = resolve(process.env.MEDIA ?? 'docs/media');

function ffmpeg(...args) {
  const { status } = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' });
  if (status !== 0) throw new Error('ffmpeg stopped');
}
const megabytes = (file) => statSync(file).size / 1e6;
const secondsIn = (file) => {
  const show = ['-show_entries', 'format=duration', '-of', 'csv=p=0'];
  return Number(spawnSync('ffprobe', ['-v', 'error', ...show, file], { encoding: 'utf8' }).stdout);
};
/** The loop begins a little later, and that little comes at its end, on top of the last pictures. */
const dissolved = (long, soft) =>
  `split[a][b];[a]trim=start=${soft},setpts=PTS-STARTPTS[rest];` +
  `[b]trim=end=${soft},setpts=PTS-STARTPTS[begin];` +
  `[rest][begin]xfade=duration=${soft}:offset=${long - 2 * soft},`;
const size = (file) => `${file}: ${megabytes(file).toFixed(1)} MB`;

for (const folder of [SITE, DOCS]) mkdirSync(folder, { recursive: true });
const names = process.argv.slice(2);
for (const film of names.length ? names : Object.keys(LOOPS)) {
  const { width, quality, most, site, dissolve } = LOOPS[film];
  const { loop: cut, still } = secondsOf(film);
  const from = [join(OUT, `${film}.mp4`), join(OUT, 'takes', `${film}.mp4`)].find(existsSync);
  if (!from) throw new Error(`${film} is missing: run shoot.mjs and cut.mjs first`);
  const [loop, picture] = [join(DOCS, `${film}.webp`), join(DOCS, `${film}.jpg`)];
  const small = `scale=${width}:-2:flags=lanczos`;
  const part = cut ? ['-ss', String(cut[0]), '-t', String(cut[1])] : [];
  const soft = dissolve ? dissolved(cut ? cut[1] : secondsIn(from), dissolve) : '';
  // A film with much movement gets heavier. Then its pictures get a little simpler, not fewer.
  for (let q = quality; ; q -= 6) {
    const webp = ['-c:v', 'libwebp_anim', '-quality', q, '-compression_level', 4, '-loop', 0];
    ffmpeg(...part, '-i', from, '-vf', soft + small, ...webp.map(String), '-an', loop);
    console.log(size(loop), `with quality ${q}`);
    if (megabytes(loop) <= most) break;
    if (q < 16) throw new Error(`${film} does not fit into ${most} MB: make its loop shorter`);
  }
  const at = [still < 0 ? '-sseof' : '-ss', String(still)];
  ffmpeg(...at, '-i', from, '-frames:v', '1', '-vf', small, '-q:v', '3', picture);
  if (!site) continue;
  const whole = join(SITE, `${film}.mp4`);
  const x264 = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-pix_fmt', 'yuv420p'];
  ffmpeg('-i', from, ...x264, '-an', '-movflags', '+faststart', whole);
  console.log(size(whole));
}
