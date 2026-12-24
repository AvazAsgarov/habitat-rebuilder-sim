/**
 * Makes the versions that people see. GitHub removes autoplay from a video but plays an animated WebP,
 * so the README shows a small loop that leads to the whole film on the site.
 * Usage: node tools/films/share.mjs <film>... (all of them without a name)
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const OUT = resolve(process.env.FILMS ?? 'dist-films');
const SITE = join(OUT, 'site');
const DOCS = resolve(process.env.MEDIA ?? 'docs/media');

/**
 * Everything that people see: a film from cut.mjs, or a take as it is. A loop has all 60 pictures of
 * a second and stays under 8 MB. `loop` says where it begins and how long it is, in seconds, when the
 * film is longer.
 * `still` is the second that people see who asked their computer for less motion; a negative one
 * counts from the end. `site` puts the whole film on the site too.
 */
const FILMS = {
  trailer: { width: 800, quality: 40, loop: [5.4, 10.1], still: 14.4, site: true },
  'first-tree': { width: 800, quality: 40, loop: [8, 9], still: -1.5, site: true },
  build: { width: 960, quality: 45, still: 7 },
  duel: { width: 800, quality: 45, still: 3.2 },
  penalty: { width: 800, quality: 45, still: 1.6 },
  cameras: { width: 800, quality: 40, still: 0.8 },
  gears: { width: 800, quality: 40, still: 3.6 },
};

function ffmpeg(...args) {
  const { status } = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' });
  if (status !== 0) throw new Error('ffmpeg stopped');
}
const size = (file) => `${file}: ${(statSync(file).size / 1e6).toFixed(1)} MB`;

for (const folder of [SITE, DOCS]) mkdirSync(folder, { recursive: true });
const names = process.argv.slice(2);
for (const film of names.length ? names : Object.keys(FILMS)) {
  const { width, quality, loop: cut, still, site } = FILMS[film];
  const from = [join(OUT, `${film}.mp4`), join(OUT, 'takes', `${film}.mp4`)].find(existsSync);
  if (!from) throw new Error(`${film} is missing: run shoot.mjs and cut.mjs first`);
  const [loop, picture] = [join(DOCS, `${film}.webp`), join(DOCS, `${film}.jpg`)];
  const small = `scale=${width}:-2:flags=lanczos`;
  const webp = ['-c:v', 'libwebp_anim', '-quality', quality, '-compression_level', 4, '-loop', 0];
  const part = cut ? ['-ss', String(cut[0]), '-t', String(cut[1])] : [];
  ffmpeg(...part, '-i', from, '-vf', small, ...webp.map(String), '-an', loop);
  const at = [still < 0 ? '-sseof' : '-ss', String(still)];
  ffmpeg(...at, '-i', from, '-frames:v', '1', '-vf', small, '-q:v', '3', picture);
  console.log(size(loop), size(picture));
  if (!site) continue;
  const whole = join(SITE, `${film}.mp4`);
  const x264 = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-pix_fmt', 'yuv420p'];
  ffmpeg('-i', from, ...x264, '-an', '-movflags', '+faststart', whole);
  console.log(size(whole));
}
