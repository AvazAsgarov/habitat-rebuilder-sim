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
  /** Milliseconds of the graphics chip that the hall round the field may take for each picture. */
  readonly hall: number;
}

export const LEVELS: Record<Level, LevelSettings> = {
  high: { pixels: 4.2e6, ratio: 2, shadowMap: 2048, anisotropy: 16, hall: 1.5 },
  balanced: { pixels: 2.4e6, ratio: 1.5, shadowMap: 1536, anisotropy: 6, hall: 1.5 },
  fast: { pixels: 1.05e6, ratio: 1, shadowMap: 1024, anisotropy: 2, hall: 0 },
};

/** Pixels per CSS pixel for a window of this size. `high` draws finer than the screen shows. */
export function pixelRatio(level: Level, width: number, height: number, device: number): number {
  const { pixels, ratio } = LEVELS[level];
  const wanted = level === 'high' ? Math.max(device, 1.4) : device;
  return Math.min(wanted, ratio, Math.sqrt(pixels / Math.max(1, width * height)));
}

/** 60 pictures a second leave 16.7 ms; above this the eye sees it. */
const SLOW = 21;
/** Up to this mean time a picture is only a little late, and an empty hall may be enough. */
const A_LITTLE = 28;
/** One longer gap means a hidden tab or a loading pause. Several in a row are slow pictures. */
const PAUSE = 250;
const WINDOW = 1000;
/** Loading a match costs a few slow pictures that say nothing about playing. */
const GRACE = 1500;

/**
 * The automatic setting: starts balanced and steps down after a second of slow pictures. When they
 * are only a little slow, the hall goes first and the field stays as sharp as it was. It never steps
 * up again by itself, because then the picture would flip back and forth.
 */
export class QualityGovernor {
  private current: Level;
  private isHallEmpty = false;
  private spent = 0;
  private slow = 0;
  private pictures = 0;
  private grace = GRACE;
  private wasLong = false;

  constructor(private setting: Quality) {
    this.current = setting === 'auto' ? 'balanced' : setting;
  }

  get level(): Level {
    return this.current;
  }

  /** Milliseconds that the hall may take for each picture. */
  get hall(): number {
    return this.isHallEmpty ? 0 : LEVELS[this.current].hall;
  }

  set(setting: Quality): void {
    if (setting === this.setting) return;
    this.setting = setting;
    this.isHallEmpty = false;
    this.current = setting === 'auto' ? 'balanced' : setting;
    this.settle();
  }

  /** Call after a load or a resize: the next pictures do not count. */
  settle(): void {
    this.grace = GRACE;
    this.startOver();
  }

  /**
   * Takes the time since the last picture, and whether there was a full hall in it. Returns true when
   * the level or the hall has changed.
   */
  update(ms: number, hasHall = false): boolean {
    if (this.setting !== 'auto' || this.current === 'fast') return false;
    const isPause = ms > PAUSE && !this.wasLong;
    this.wasLong = ms > PAUSE;
    if (isPause) return false;
    if (this.grace > 0) {
      this.grace -= ms;
      return false;
    }
    this.spent += ms;
    this.pictures += 1;
    if (ms > SLOW) this.slow += ms;
    if (this.spent < WINDOW) return false;
    const mostlySlow = this.slow > this.spent * 0.6;
    const isALittle = this.spent / this.pictures < A_LITTLE;
    this.startOver();
    if (!mostlySlow) return false;
    if (isALittle && hasHall && !this.isHallEmpty) this.isHallEmpty = true;
    else this.current = 'fast';
    this.grace = GRACE;
    return true;
  }

  private startOver(): void {
    this.spent = 0;
    this.slow = 0;
    this.pictures = 0;
  }
}
