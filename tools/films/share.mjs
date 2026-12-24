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

/** `still`: the second that people see who asked their computer for less motion. */
const FILMS = {
  trailer: { width: 800, fps: 15, quality: 45, still: 10.6 },
};

function ffmpeg(...args) {
  const { status } = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' });
  if (status !== 0) throw new Error('ffmpeg stopped');
}
const size = (file) => `${file}: ${(statSync(file).size / 1e6).toFixed(1)} MB`;

for (const folder of [SITE, DOCS]) mkdirSync(folder, { recursive: true });
const names = process.argv.slice(2);
for (const film of names.length ? names : Object.keys(FILMS)) {
  const { width, fps, quality, still } = FILMS[film];
  const from = join(OUT, `${film}.mp4`);
  if (!existsSync(from)) throw new Error(`${from} is missing: run shoot.mjs and cut.mjs first`);
  const [whole, loop, picture] = [
    join(SITE, `${film}.mp4`),
    join(DOCS, `${film}.webp`),
    join(DOCS, `${film}.jpg`),
  ];
  const x264 = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-pix_fmt', 'yuv420p'];
  ffmpeg('-i', from, ...x264, '-an', '-movflags', '+faststart', whole);
  const small = `scale=${width}:-2:flags=lanczos`;
  const webp = ['-c:v', 'libwebp_anim', '-quality', quality, '-compression_level', 6, '-loop', 0];
  ffmpeg('-i', from, '-vf', `fps=${fps},${small}`, ...webp.map(String), '-an', loop);
  ffmpeg('-ss', String(still), '-i', from, '-frames:v', '1', '-vf', small, '-q:v', '3', picture);
  for (const file of [whole, loop, picture]) console.log(size(file));
}
