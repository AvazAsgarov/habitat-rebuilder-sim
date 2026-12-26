import type { Action } from '../control/types';
import type { Hands } from './protocol';

type KeyMap = Readonly<Record<string, Action>>;

/**
 * Remembers which actions are held. Two keys can stand for the same action (W and the up arrow), so
 * it counts keys, not actions.
 */
export class HeldKeys {
  private readonly down = new Set<string>();
  private pressed = new Set<Action>();

  constructor(private readonly keys: KeyMap) {}

  /**
   * Returns true when the key drives the robot, so the page must not use it for scrolling. A key
   * that only repeats was pressed before a pause: it is held again, but it is no new press.
   */
  press(code: string, repeat = false): boolean {
    const action = this.keys[code];
    if (!action) return false;
    if (!this.down.has(code)) {
      this.down.add(code);
      if (!repeat) this.pressed.add(action);
    }
    return true;
  }

  release(code: string): void {
    this.down.delete(code);
  }

  /** Lets go of everything: a key released while the window is away is never reported. */
  clear(): void {
    this.down.clear();
    this.pressed.clear();
  }

  /** What is held now, and what was pressed since the last call. */
  takeHands(): Hands {
    return { held: this.held(), pressed: this.takePressed() };
  }

  held(): Action[] {
    return [...new Set([...this.down].map((code) => this.keys[code]!))];
  }

  /** Actions pressed since the last call. */
  takePressed(): Action[] {
    const pressed = [...this.pressed];
    this.pressed = new Set();
    return pressed;
  }
}
