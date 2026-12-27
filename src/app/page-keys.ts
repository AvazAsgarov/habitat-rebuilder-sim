/** What a key does on each page. The keys that drive a robot go first to the people of the match. */
import { PAGE_KEYS, REPLAY_KEYS, type KeySet } from '../control';
import type { UiActions } from '../ui/types';
import type { JudgeRoom } from './judge-room';
import type { People } from './people';
import type { ReplayRoom } from './replay-room';

export type Screen =
  'home' | 'loading' | 'match' | 'paused' | 'replay' | 'result' | 'judging' | 'error';

/** What the page is asked for with its keys. */
export interface KeyActions extends Pick<
  UiActions,
  'pause' | 'resume' | 'rewind' | 'openReplay' | 'closeReplay' | 'nextCamera'
> {
  readonly replay: ReplayRoom;
  readonly judge: JudgeRoom;
  stopAtOnce(): void;
  toggleSound(): void;
  toggleKeys(): void;
  toggleLog(): void;
  askRescue(): void;
}

/** How the page stands when the key is pressed. `keys`: the ones that two people have chosen. */
interface Now {
  readonly screen: Screen;
  readonly people: People;
  readonly keys: KeySet;
}

export class PageKeys {
  constructor(
    private readonly game: KeyActions,
    private readonly now: () => Now,
  ) {}

  up(event: KeyboardEvent): void {
    this.hear(event);
    this.now().people.release(event.code);
    this.game.replay.release(event.code);
    this.game.judge.release(event.code);
  }

  private hear(event: KeyboardEvent): void {
    const { screen, people } = this.now();
    if (!event.shiftKey) people.releaseShift();
    // Alt alone takes the keys to the menu of the browser. It is close to the keys of both.
    if (event.key === 'Alt' && screen === 'match' && people.areTwo) event.preventDefault();
  }

  down(event: KeyboardEvent): void {
    this.hear(event);
    const { screen, people } = this.now();
    const isMatch = screen === 'match';
    const areTwo = isMatch && people.areTwo;
    const isShortcut = event.ctrlKey || event.altKey || event.metaKey;
    // One of two people may hold such a key by mistake, and that takes no key from the other one.
    if (isShortcut && !areTwo) return;
    // Some browsers go to the page before with this key, and the match would be gone.
    if (event.code === PAGE_KEYS.back) event.preventDefault();
    // Tab lies beside Q. It would take the keys out of the page, and that stops the match for both.
    if (event.code === 'Tab' && (isMatch || screen === 'loading')) event.preventDefault();
    if (isMatch && people.press(event.code, event.repeat)) return event.preventDefault();
    // Whoever holds a key when the match opens drives from the first step. A tap before is over.
    if (screen === 'loading' && people.press(event.code, true)) return event.preventDefault();
    if (event.code !== PAGE_KEYS.pause && !this.isSoundKey(event.code)) {
      if (screen === 'replay') return this.inReplay(event);
      if (screen === 'judging') return this.inJudging(event);
    }
    const act = this.actionOf(event.code);
    // For Ctrl and H the browser would open its history, in the middle of the match.
    if (act && isShortcut) event.preventDefault();
    if (!event.repeat) act?.();
  }

  /** What a key of the page does now, or null when it is none. */
  private actionOf(code: string): (() => void) | null {
    const { game } = this;
    const { screen, people, keys } = this.now();
    if (code === PAGE_KEYS.pause) return () => this.stopOrGoOn();
    if (this.isSoundKey(code)) return () => game.toggleSound();
    if (code === PAGE_KEYS.replay) return () => game.openReplay();
    if (code === PAGE_KEYS.back) return () => this.rewind();
    if (screen !== 'match') return null;
    if (code === PAGE_KEYS.help) return () => game.toggleKeys();
    // With the letters the usual key of the list drives a robot.
    const { penalties } = people.areTwo ? keys.both : PAGE_KEYS;
    if (code === penalties) return () => game.toggleLog();
    const wish = people.wish(code);
    if (!wish) return null;
    if (wish.for === 'camera') return () => game.nextCamera(wish.team);
    return () => game.askRescue();
  }

  /** While two drive, one of them holds the usual key for a rescue, or a key beside it. */
  private isSoundKey(code: string): boolean {
    const { screen, people, keys } = this.now();
    const areTwo = screen !== 'home' && people.areTwo;
    if (areTwo && code === keys.both.sound) return true;
    return code === PAGE_KEYS.sound && !(areTwo && screen === 'match');
  }

  /** For two the key lies beside one that places the cone, so they have to stop the match first. */
  private rewind(): void {
    const { screen, people } = this.now();
    if (screen === 'paused' || !people.areTwo) this.game.rewind();
  }

  private stopOrGoOn(): void {
    const { game } = this;
    const { screen } = this.now();
    if (screen === 'match') game.pause();
    else if (screen === 'paused') game.resume();
    else if (screen === 'replay') game.closeReplay();
    else if (screen === 'judging') game.judge.togglePause();
    // Whoever presses it twice, because nothing happens yet, still wants to stop.
    else if (screen === 'loading') game.stopAtOnce();
  }

  /** A button that was reached with Tab answers to these keys itself. */
  private isForButton(event: KeyboardEvent): boolean {
    const { play, playRight } = REPLAY_KEYS;
    const isOnButton = event.target instanceof HTMLButtonElement;
    if (!isOnButton || (event.code !== play && event.code !== playRight)) return false;
    // It is still down from the match, in which it gripped.
    if (event.repeat) event.preventDefault();
    return true;
  }

  private inJudging(event: KeyboardEvent): void {
    if (!this.isForButton(event) && this.game.judge.press(event.code, event.repeat))
      event.preventDefault();
  }

  private inReplay(event: KeyboardEvent): void {
    if (this.isForButton(event)) return;
    if (this.game.replay.press(event.code, event.repeat)) event.preventDefault();
    else if (event.code === PAGE_KEYS.camera && !event.repeat) this.game.nextCamera();
  }
}
