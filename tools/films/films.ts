/** Every film that people see, and what it is made of. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { shots as trailer } from './edit/trailer/shots';
import { beginOf, pageOf, type Shot } from './page';

const EDIT = join(import.meta.dirname, 'edit');

/** Cut out of several takes. Each one is a list of shots, or a page of its own in the folder edit. */
const SHOTS: Readonly<Record<string, readonly Shot[]>> = { trailer };
export const CUTS: readonly string[] = ['trailer', 'first-tree', 'build'];

/** What our pages show of a film, or of a take as it is. */
interface Shown {
  readonly width: number;
  /**
   * The second of the still picture. A negative one counts from the end, and with a shot it counts
   * from the beginning of that shot.
   */
  readonly still: number | { readonly shot: string; readonly plus: number };
  /** A loop that moves. People who asked their computer for less motion see the still picture. */
  readonly loop?: Loop;
  /** The whole film goes onto the site too. */
  readonly site?: true;
  /** Its still picture is no picture of our pages. It goes here, 1200x630 as a chat wants it. */
  readonly link?: string;
}
interface Loop {
  readonly quality: number;
  /** The most that it may weigh, in MB. A test adds up what each page of ours loads. */
  readonly most: number;
  /**
   * Packs every picture whole. Otherwise only what has changed is packed, which is lighter while the
   * camera stands. When it moves, that leaves grey spots on a wall that slowly gets darker.
   */
  readonly whole?: true;
  /** Begin and length in seconds, or from which shot to which. Without it the whole film. */
  readonly part?: readonly [number, number] | { readonly from: string; readonly to: string };
}
/** `npm run films` makes them in this order. What takes longest comes last. */
export const SHOWN: Readonly<Record<string, Shown>> = {
  hall: { width: 1280, still: 1.5 },
  path: { width: 1280, still: 0.8 },
  duel: { width: 800, still: 3.2, loop: { quality: 45, most: 2.4 } },
  friends: { width: 960, still: 3.1, loop: { quality: 45, most: 2.6 } },
  penalty: { width: 960, still: 3 },
  // From strip to strip: where it begins again, the strip covers nearly the whole picture.
  replay: { width: 960, still: 4, loop: { quality: 80, most: 2.6, part: [0.21, 5.58] } },
  'ramp-run': { width: 960, still: -0.3, loop: { quality: 55, most: 1.8 } },
  precision: { width: 960, still: 1.35 },
  // Not in the README, but on the pages that explain what they show.
  cameras: { width: 800, still: 0.8, loop: { quality: 40, most: 3.9 } },
  gears: { width: 800, still: 3.6, loop: { quality: 40, most: 4.2, part: [0.7, 5] } },
  build: { width: 960, still: 7, loop: { quality: 45, most: 2.7 } },
  // What a chat shows for the address of the simulator.
  share: { width: 1200, still: -0.25, link: 'public/share.jpg' },
  trailer: {
    ...{ width: 800, still: { shot: 'tree', plus: 1.1 }, site: true },
    loop: { quality: 28, most: 6.9, whole: true, part: { from: 'cone', to: 'tree' } },
  },
  'first-tree': { width: 960, still: -1.5, site: true },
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
  return [...new Set([...page.matchAll(/assets\/takes\/([\w-]+)\.mp4/g)].map(([, take]) => take!))];
}

/** Begin and length of the loop, and the second of the still picture, in seconds of the film. */
export function secondsOf(film: string): { part?: [number, number]; still: number } {
  const { loop, still } = SHOWN[film]!;
  const shots = SHOTS[film] ?? [];
  const last = (take: string) => shots.find((shot) => shot.take === take)!.seconds;
  const at = typeof still === 'number' ? still : beginOf(shots, still.shot) + still.plus;
  const part = loop?.part;
  if (!part) return { still: at };
  if (!('from' in part)) return { part: [part[0], part[1]], still: at };
  const begin = beginOf(shots, part.from);
  return { part: [begin, beginOf(shots, part.to) + last(part.to) - begin], still: at };
}
