/** What each quality level costs, and when the automatic setting steps down. */
import type { Quality } from '../progress/types';

export type Level = Exclude<Quality, 'auto'>;

export interface LevelSettings {
  /** Most pixels to draw; bigger windows are drawn smaller and stretched. */
  readonly pixels: number;
  /** Most pixels per CSS pixel. */
  readonly ratio: number;
  readonly shadowMap: number;
  readonly anisotropy: number;
}

export const LEVELS: Record<Level, LevelSettings> = {
  high: { pixels: 4.2e6, ratio: 2, shadowMap: 2048, anisotropy: 16 },
  balanced: { pixels: 2.4e6, ratio: 1.5, shadowMap: 1536, anisotropy: 6 },
  fast: { pixels: 1.05e6, ratio: 1, shadowMap: 1024, anisotropy: 2 },
};

/** Pixels per CSS pixel for a window of this size. `high` draws finer than the screen shows. */
export function pixelRatio(level: Level, width: number, height: number, device: number): number {
  const { pixels, ratio } = LEVELS[level];
  const wanted = level === 'high' ? Math.max(device, 1.4) : device;
  return Math.min(wanted, ratio, Math.sqrt(pixels / Math.max(1, width * height)));
}

/** 60 pictures a second leave 16.7 ms; above this the eye sees it. */
const SLOW = 21;
/** One longer gap means a hidden tab or a loading pause. Several in a row are slow pictures. */
const PAUSE = 250;
const WINDOW = 1000;
/** Loading a match costs a few slow pictures that say nothing about playing. */
const GRACE = 1500;

/**
 * The automatic setting: starts balanced and steps down after a second of slow pictures. It never
 * steps up again by itself, because then the picture would flip back and forth.
 */
export class QualityGovernor {
  private current: Level;
  private spent = 0;
  private slow = 0;
  private grace = GRACE;
  private wasLong = false;

  constructor(private setting: Quality) {
    this.current = setting === 'auto' ? 'balanced' : setting;
  }

  get level(): Level {
    return this.current;
  }

  set(setting: Quality): void {
    if (setting === this.setting) return;
    this.setting = setting;
    this.current = setting === 'auto' ? 'balanced' : setting;
    this.settle();
  }

  /** Call after a load or a resize: the next pictures do not count. */
  settle(): void {
    this.grace = GRACE;
    this.spent = 0;
    this.slow = 0;
  }

  /** Takes the time since the last picture. Returns true when the level has changed. */
  update(ms: number): boolean {
    if (this.setting !== 'auto' || this.current === 'fast') return false;
    const isPause = ms > PAUSE && !this.wasLong;
    this.wasLong = ms > PAUSE;
    if (isPause) return false;
    if (this.grace > 0) {
      this.grace -= ms;
      return false;
    }
    this.spent += ms;
    if (ms > SLOW) this.slow += ms;
    if (this.spent < WINDOW) return false;
    const mostlySlow = this.slow > this.spent * 0.6;
    this.spent = 0;
    this.slow = 0;
    if (!mostlySlow) return false;
    this.current = 'fast';
    this.grace = GRACE;
    return true;
  }
}
