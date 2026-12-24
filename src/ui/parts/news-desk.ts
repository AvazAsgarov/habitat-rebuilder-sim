/** Shows news one after the other. While the match is paused, their time stands still. */
import { queueUp, showTime, type News, type NewsKind } from '../logic/news';

/** Between two news the first one leaves. */
const LEAVE_MS = 220;

export interface NewsDesk<T> {
  add(news: News<T>): void;
  pause(): void;
  resume(): void;
  /** Takes everything away at once. */
  clear(): void;
}

interface Shown {
  readonly kind: NewsKind;
  /** Milliseconds on display before `since`. */
  before: number;
  since: number;
}

/** `show` puts one thing on the screen, `hide` takes it away again. */
export function createNewsDesk<T>(show: (news: News<T>) => void, hide: () => void): NewsDesk<T> {
  let waiting: News<T>[] = [];
  let shown: Shown | null = null;
  let leaving = false;
  let paused = false;
  let timer = 0;

  function next(): void {
    leaving = false;
    const [first, ...others] = waiting;
    if (paused || !first) return;
    waiting = others;
    shown = { kind: first.kind, before: 0, since: performance.now() };
    show(first);
    run();
  }

  function run(): void {
    clearTimeout(timer);
    if (!shown || paused) return;
    const seen = shown.before + performance.now() - shown.since;
    timer = window.setTimeout(leave, showTime(shown.kind, waiting.length > 0) - seen);
  }

  function leave(): void {
    shown = null;
    leaving = true;
    hide();
    timer = window.setTimeout(next, LEAVE_MS);
  }

  return {
    add(news) {
      waiting = queueUp(waiting, news);
      if (shown) run();
      else if (!leaving) next();
    },
    pause() {
      paused = true;
      if (!shown) return;
      clearTimeout(timer);
      shown.before += performance.now() - shown.since;
    },
    resume() {
      paused = false;
      if (shown) {
        shown.since = performance.now();
        run();
      } else if (!leaving) next();
    },
    clear() {
      clearTimeout(timer);
      if (shown) hide();
      waiting = [];
      shown = null;
      leaving = false;
      paused = false;
    },
  };
}
