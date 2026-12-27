/** What stands behind the menu: the chosen robot on its field, or the one that the menu shows instead. */
import type { Settings } from '../progress';
import type { Covered, GameView } from '../render/types';
import { otherTeam } from '../spec/field';
import type { ShownRobot } from '../ui/types';

/** Long enough for the menu to draw what was chosen. */
const ANSWER_MS = 60;

export class Backdrop {
  private timer = 0;
  /** What the menu hides of the picture, and the robot that it shows instead of the chosen one. */
  private covered: Covered | undefined;
  private guest: ShownRobot | null = null;

  constructor(
    private readonly view: () => GameView | null,
    private readonly settings: () => Settings,
    private readonly isHome: () => boolean,
  ) {}

  cover(covered: Covered, guest: ShownRobot | null = null): void {
    const { covered: before } = this;
    const isSameRobot =
      guest?.robotId === this.guest?.robotId && guest?.isRival === this.guest?.isRival;
    if (before?.left === covered.left && before.bottom === covered.bottom && isSameRobot) return;
    this.covered = covered;
    this.guest = guest;
    this.showSoon();
  }

  /** Building a robot takes a moment: the menu answers first, and of many quick changes only the last one is built. */
  showSoon(): void {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      if (this.isHome()) this.draw();
    }, ANSWER_MS);
  }

  show(): void {
    clearTimeout(this.timer);
    this.draw();
  }

  private draw(): void {
    const { robotId, side } = this.settings();
    const { covered, guest } = this;
    // The next opponent stands on the other half, as in the match.
    const team = guest?.isRival ? otherTeam(side) : side;
    this.view()?.showIdle(guest?.robotId ?? robotId, { covered, team });
  }
}
