/** Shows news one after the other. While the match is paused, their time stands still. */
import { HURRY_MS, queueUp, showTime, takesOver, type News } from '../logic/news';

/** Between two news the first one leaves. */
const LEAVE_MS = 220;

export interface NewsDesk<T> {
  add(news: News<T>): void;
  /** Takes news away that are not true any more. */
  check(): void;
  pause(): void;
  resume(): void;
  /** Takes everything away at once. */
  clear(): void;
}

export interface NewsStand<T> {
  /** False when time has overtaken the news, such as a lead that is lost again. */
  isTrue(news: News<T>): boolean;
  show(news: News<T>): void;
  /** Begins to take away what is shown. */
  leave(): void;
  /** Nothing may be left of it now. */
  empty(): void;
}

interface Shown<T> {
  readonly news: News<T>;
  /** Milliseconds on display before `since`. */
  before: number;
  since: number;
}

export function createNewsDesk<T>(stand: NewsStand<T>): NewsDesk<T> {
  let waiting: News<T>[] = [];
  let shown: Shown<T> | null = null;
  let leaving = false;
  let paused = false;
  let timer = 0;

  const seenFor = ({ before, since }: Shown<T>): number => before + performance.now() - since;

  /** Decides what stands on display now, and for how long. */
  function arrange(): void {
    if (paused || leaving) return;
    waiting = waiting.filter(stand.isTrue);
    const first = waiting[0];
    if (shown && !(first && takesOver(first, shown.news))) return keepTime(shown);
    if (!first) return;
    waiting = waiting.slice(1);
    if (shown) {
      stand.empty();
      // Everything else can be read on the scoreboard as well.
      const unread = shown.news.kind === 'own-loss' && seenFor(shown) < HURRY_MS;
      if (unread) waiting = queueUp(waiting, shown.news);
    }
    shown = { news: first, before: 0, since: performance.now() };
    stand.show(first);
    keepTime(shown);
  }

  function keepTime(now: Shown<T>): void {
    clearTimeout(timer);
    const left = showTime(now.news.kind, waiting.length > 0) - seenFor(now);
    timer = window.setTimeout(leave, left);
  }

  function leave(): void {
    clearTimeout(timer);
    shown = null;
    leaving = true;
    stand.leave();
    timer = window.setTimeout(() => {
      stand.empty();
      leaving = false;
      arrange();
    }, LEAVE_MS);
  }

  return {
    add(news) {
      waiting = queueUp(waiting, news);
      arrange();
    },
    check() {
      if (shown && !paused && !stand.isTrue(shown.news)) leave();
    },
    pause() {
      paused = true;
      if (!shown) return;
      clearTimeout(timer);
      shown.before = seenFor(shown);
    },
    resume() {
      paused = false;
      if (shown) shown.since = performance.now();
      arrange();
    },
    clear() {
      clearTimeout(timer);
      stand.empty();
      waiting = [];
      shown = null;
      leaving = false;
      paused = false;
    },
  };
}
