/**
 * Which keys may reach the buttons of a page that came by surprise. Whoever plays goes on pressing
 * for a moment, and two people for longer than one. The keys for the claws are the keys that press
 * a button, so one of those presses could start the next match before anybody saw the result.
 *
 * All times are in milliseconds on the clock of the browser's events. A busy page hears of a press
 * later than it was made, and only the moment of the press counts.
 */
import { PAGE_KEYS } from '../../control';

/** So long all keys have to be quiet. */
export const QUIET_MS = 1000;
/** So long a page that somebody has asked for ignores a second press by mistake. */
export const ASKED_MS = 250;
/** Later than this nobody has to wait, even if somebody never stops pressing. */
export const LONGEST_MS = 3000;

const PRESSING = [' ', 'Enter'];
/** With them the focus walks from button to button. */
const WALKING = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
/** These belong to the page and not to a robot, so nobody who uses them is still driving. */
const OF_THE_PAGE: readonly string[] = ['Tab', PAGE_KEYS.pause, PAGE_KEYS.back];

export interface Key {
  /** What the key means, such as "Enter". */
  readonly key: string;
  /** Which key it is. The two keys with "Enter" differ here. */
  readonly code: string;
  readonly repeat: boolean;
  /** When it went down or up. */
  readonly at: number;
}

export class Quiet {
  private needed = 0;
  /** From this moment on a press counts. */
  private opens = 0;
  private latest = 0;
  /** Somebody walks through the page or has pressed one of its buttons, so nobody is playing. */
  private isInUse = false;
  /** Somebody asked for the page, so nobody is playing any more. */
  private isAsked = false;
  /** Keys that went down on this page, when it was listening. */
  private readonly begun = new Set<string>();

  /** `holdsArrows`: on this page an arrow key from the match would walk to another button. */
  constructor(private readonly holdsArrows = true) {}

  /** Somebody has asked for the page. */
  ask(at: number): void {
    this.needed = ASKED_MS;
    this.isInUse = false;
    this.isAsked = true;
    this.begin(at);
  }

  /** The page comes by surprise. Until it is drawn, nobody can mean one of its buttons. */
  wait(needed: number): void {
    this.needed = needed;
    this.opens = Infinity;
    this.isInUse = false;
    this.isAsked = false;
    this.begun.clear();
  }

  /** The page can be seen. */
  begin(at: number): void {
    this.opens = at + this.needed;
    this.latest = at + Math.max(this.needed, LONGEST_MS);
    this.begun.clear();
  }

  /**
   * Somebody has come back to the window and has to find the keys first. The Tab key leaves the
   * page behind its last button and comes in again at the first one, and that is no break.
   */
  comeBack(at: number): void {
    if (this.opens !== Infinity && !this.isInUse) this.begin(at);
  }

  /** Somebody uses the page itself. Whoever has asked for it is alone, so nothing is left to wait for. */
  use(at: number): void {
    this.isInUse = true;
    if (this.isAsked) this.opens = Math.min(this.opens, at);
  }

  /** Whether a press at this moment counts. */
  isOpen(at: number): boolean {
    return at >= this.opens;
  }

  /** Whether the page may know that this key went down. */
  press(key: Key): boolean {
    const presses = PRESSING.includes(key.key);
    const walks = WALKING.includes(key.key);
    const matters = presses || walks;
    if (key.code === 'Tab') this.use(key.at);
    // A key that is held may walk on through the buttons, but it presses only once.
    if (key.repeat) return !matters || (!presses && this.begun.has(key.code));
    if (this.isOpen(key.at) || (walks && !this.holdsArrows)) {
      this.begun.add(key.code);
      if (matters) this.use(key.at);
      return true;
    }
    this.hear(key);
    return !matters;
  }

  /** Whether the page may know that this key went up. The space key presses a button only then. */
  release(key: Key): boolean {
    const isOurs = this.begun.delete(key.code);
    if (!this.isOpen(key.at)) this.hear(key);
    return isOurs || !PRESSING.includes(key.key);
  }

  /** Somebody is still playing, so the page waits a little longer. */
  private hear({ code, at }: Key): void {
    if (this.opens === Infinity || this.isAsked || OF_THE_PAGE.includes(code)) return;
    const again = at + Math.min(this.needed, QUIET_MS);
    this.opens = Math.min(this.latest, Math.max(this.opens, again));
  }
}
