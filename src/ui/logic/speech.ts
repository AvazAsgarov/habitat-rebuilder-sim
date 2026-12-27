/**
 * What a screen reader hears in a match. It reads only the last text that stands there, so two at once
 * are one lost. News that comes once goes first: points, a step that is done, what going back costs.
 * The line above the keys stays there for longer, so it can wait.
 */
export const NEWS_SECONDS = 3;

export class Speech {
  /** The line as it was heard last. */
  private heard = '';
  private heardAt = -Infinity;
  private newsUntil = -Infinity;

  constructor(private readonly write: (text: string) => void) {}

  /** `now`: seconds on the clock of the page. `line`: what of the line above the keys it says, too. */
  news(text: string, now: number, line?: string): void {
    this.write(text);
    this.newsUntil = now + NEWS_SECONDS;
    if (line !== undefined) this.heard = line;
    // Nobody has heard a line that stood there so briefly.
    else if (now - this.heardAt < 1) this.heard = '';
  }

  /** Call it as often as you like: each new line is said once. */
  line(text: string, now: number): void {
    if (!text || text === this.heard || now < this.newsUntil) return;
    this.write(text);
    [this.heard, this.heardAt] = [text, now];
  }
}
