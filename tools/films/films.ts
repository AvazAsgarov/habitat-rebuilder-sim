/** Every film that people see, and what it is made of. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { shots as trailer } from './edit/trailer/shots';
import { beginOf, pageOf, type Shot } from './page';

const EDIT = join(import.meta.dirname, 'edit');

/** Cut out of several takes. Each one is a list of shots, or a page of its own in the folder edit. */
const SHOTS: Readonly<Record<string, readonly Shot[]>> = { trailer };
export const CUTS: readonly string[] = ['trailer', 'first-tree', 'build'];

/** The loop of a film in the README, which leads to the whole film or shows a take as it is. */
interface Loop {
  readonly width: number;
  readonly quality: number;
  /** The most that it may weigh, in MB. A test adds up what each page of ours loads. */
  readonly most: number;
  /** Where it begins and how long it is, in seconds, or from which shot to which. */
  readonly loop?: readonly [number, number] | { readonly from: string; readonly to: string };
  /**
   * The second that people see who asked their computer for less motion. A negative one counts from
   * the end, and with a shot it counts from the beginning of that shot.
   */
  readonly still: number | { readonly shot: string; readonly plus: number };
  /** The whole film goes onto the site too. */
  readonly site?: boolean;
}
export const LOOPS: Readonly<Record<string, Loop>> = {
  trailer: {
    width: 800,
    quality: 40,
    most: 7.2,
    site: true,
    loop: { from: 'cone', to: 'tree' },
    still: { shot: 'tree', plus: 1.1 },
  },
  'first-tree': {
    // Wider than the other loops: people read the keys.
    width: 960,
    quality: 40,
    most: 5.2,
    site: true,
    loop: [10.2, 7.5],
    still: -1.5,
  },
  build: { width: 960, quality: 45, most: 2.8, still: 7 },
  duel: { width: 800, quality: 45, most: 2.3, still: 3.2 },
  friends: { width: 960, quality: 45, most: 2.7, still: 3.1 },
  penalty: { width: 800, quality: 45, most: 2.2, still: 1.6 },
  cameras: { width: 800, quality: 40, most: 3.9, still: 0.8 },
  gears: { width: 800, quality: 40, most: 4.2, loop: [0.7, 5], still: 3.6 },
  'ramp-run': { width: 960, quality: 55, most: 1.8, still: 4.2 },
  precision: { width: 960, quality: 45, most: 2.2, still: 1.35 },
  // From strip to strip: where it begins again, the strip covers nearly the whole picture.
  replay: { width: 960, quality: 80, most: 2.7, loop: [0.21, 5.58], still: 4 },
};

/** The page that HyperFrames turns into a film. */
export function pageFor(film: string): string {
  const shots = SHOTS[film];
  if (shots) return pageOf(film, shots);
  return readFileSync(join(EDIT, film, 'index.html'), 'utf8');
}

/** The takes that a film needs. */
export function takesOf(film: string): string[] {
  if (!CUTS.includes(film)) return [film];
  const page = pageFor(film);
  return [...page.matchAll(/assets\/takes\/([\w-]+)\.mp4/g)].map(([, take]) => take!);
}

/** Begin and length of the loop, and the second of the still picture, in seconds of the film. */
export function secondsOf(film: string): { loop?: [number, number]; still: number } {
  const { loop, still } = LOOPS[film]!;
  const shots = SHOTS[film] ?? [];
  const last = (take: string) => shots.find((shot) => shot.take === take)!.seconds;
  const at = typeof still === 'number' ? still : beginOf(shots, still.shot) + still.plus;
  if (!loop) return { still: at };
  if (!('from' in loop)) return { loop: [loop[0], loop[1]], still: at };
  const begin = beginOf(shots, loop.from);
  return { loop: [begin, beginOf(shots, loop.to) + last(loop.to) - begin], still: at };
}
