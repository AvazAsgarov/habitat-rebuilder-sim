/**
 * Time for a film. Nothing on the page moves by itself: every timer, animation and picture waits until
 * the film asks for the next moment. A slow computer then makes the same film, it only takes longer.
 * This file has to be loaded before all others.
 */
interface Timer {
  readonly id: number;
  readonly due: number;
  readonly every: number | null;
  readonly run: () => void;
}

let now = 0;
let ids = 1;
let timers: Timer[] = [];
let pictures: FrameRequestCallback[] = [];
const begun = new Map<Animation, number>();

const later = (run: TimerHandler, wait = 0, every: number | null, rest: unknown[]): number => {
  if (typeof run !== 'function') throw new Error('Only functions can wait');
  timers.push({ id: ids, due: now + wait, every, run: () => run(...rest) });
  return ids++;
};
const forget = (id?: number): void => {
  timers = timers.filter((timer) => timer.id !== id);
};

const realPicture = window.requestAnimationFrame.bind(window);
/** Lets the browser lay out the page. Only then does it tell the page how large its parts are. */
export const layout = (): Promise<unknown> =>
  new Promise((done) => realPicture(() => realPicture(done)));

performance.now = () => now;
Object.assign(window, {
  setTimeout: (run: TimerHandler, wait?: number, ...rest: unknown[]) =>
    later(run, wait, null, rest),
  setInterval: (run: TimerHandler, wait = 0, ...rest: unknown[]) => later(run, wait, wait, rest),
  clearTimeout: forget,
  clearInterval: forget,
  requestAnimationFrame: (run: FrameRequestCallback) => pictures.push(run),
});

export const clock = {
  get now(): number {
    return now;
  },
  /**
   * Lets something load before the film begins. The graphics card takes real time, so whoever asks
   * for it again after a moment may do so, and for the film no time passes.
   */
  async load(ready: Promise<void>): Promise<void> {
    let isOver = false;
    const over = ready.finally(() => (isOver = true));
    while (!isOver) {
      await layout();
      for (const timer of timers.filter(({ every }) => every === null)) {
        forget(timer.id);
        timer.run();
      }
    }
    await over;
  },
  /** Lets this many milliseconds pass for the whole page. */
  pass(ms: number): void {
    now += ms;
    for (const timer of timers.filter(({ due }) => due <= now)) {
      if (!timers.includes(timer)) continue;
      forget(timer.id);
      if (timer.every !== null) timers.push({ ...timer, due: now + timer.every });
      timer.run();
    }
    const due = pictures;
    pictures = [];
    for (const run of due) run(now);
    for (const animation of document.getAnimations()) {
      if (!begun.has(animation)) begun.set(animation, now);
      if (animation.playState === 'finished') continue;
      animation.pause();
      const end = Number(animation.effect?.getComputedTiming().endTime ?? 0);
      const at = now - begun.get(animation)!;
      if (at >= end) animation.finish();
      else animation.currentTime = at;
    }
  },
};
