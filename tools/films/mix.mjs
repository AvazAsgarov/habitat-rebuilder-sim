/** Lays the sound of every take under a film, exactly where its picture is. */
import { spawnSync } from 'node:child_process';

/** Seconds that each sound has before and after its take. The same number stands in stage/tape.ts. */
const MARGIN = 0.25;
/** Half of the time in which one shot fades into the next. A hard cut would click. */
const BLEND = 0.05;
/** Seconds in which the sound comes at the beginning of a film, and goes at its end. */
const [COMES, GOES] = [0.4, 1.2];

/** Every take on the page of a film: when it begins, how long it is, and what is left out before it. */
function shotsOf(page) {
  return [...page.matchAll(/<video[^>]*>/g)].map(([tag]) => {
    const value = (name) => new RegExp(`${name}="([^"]*)"`).exec(tag)?.[1];
    const [, take] = /([\w-]+)\.mp4$/.exec(value('src'));
    return {
      ...{ take, start: Number(value('data-start')), long: Number(value('data-duration')) },
      skip: Number(value('data-media-start') ?? 0),
    };
  });
}

/** `page` is the finished page of the film, `takes` the folder with the sounds, `film` has no sound. */
export function mix(page, takes, film, out) {
  const shots = shotsOf(page);
  const total = Math.max(...shots.map(({ start, long }) => start + long));
  const parts = shots.map(({ start, long, skip }, i) => {
    const before = Math.min(BLEND, start);
    const [from, to] = [skip + MARGIN - before, skip + MARGIN + long + BLEND];
    const fades = `afade=in:d=${2 * BLEND},afade=out:st=${before + long - BLEND}:d=${2 * BLEND}`;
    return (
      `[${i + 1}:a]atrim=${from}:${to},asetpts=PTS-STARTPTS,${fades},` +
      `adelay=${Math.round((start - before) * 1000)}:all=1[a${i}]`
    );
  });
  const all = shots.map((_, i) => `[a${i}]`).join('');
  const whole = [
    `amix=${shots.length}:normalize=0:dropout_transition=0`,
    ...[`atrim=0:${total}`, 'alimiter=limit=0.89:level=0'],
    ...[`afade=in:d=${COMES}`, `afade=out:st=${total - GOES}:d=${GOES}`],
  ];
  const inputs = shots.flatMap(({ take }) => ['-i', `${takes}/${take}.wav`]);
  const { status } = spawnSync(
    'ffmpeg',
    [
      ...['-v', 'error', '-y', '-i', film, ...inputs],
      ...['-filter_complex', `${parts.join(';')};${all}${whole.join(',')}[sound]`],
      ...['-map', '0:v', '-map', '[sound]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k'],
      ...['-movflags', '+faststart', out],
    ],
    { stdio: 'inherit' },
  );
  if (status !== 0) throw new Error('ffmpeg could not mix the sound');
}
