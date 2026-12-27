/**
 * The loudspeaker of the browser. It opens with the first click or key, because browsers allow nothing
 * before that, and rests whenever nothing is to be heard. If the computer has none, nothing happens.
 */

/** Milliseconds in which the sound has faded, before the loudspeaker rests. */
const FADES = 60;
const GESTURES = ['pointerdown', 'keydown'] as const;
/**
 * Milliseconds after the first click or key. To open the loudspeaker can hold up the page for a
 * fifth of a second, and by then the menu has answered.
 */
const LATER = 250;

interface SpeakerEvents {
  /** The first click or key, with the loudspeaker that it opened. */
  opened(context: AudioContext): void;
  /** Everything has to be silent now, or may sound again. */
  heard(isHeard: boolean): void;
}

export class Speaker {
  private context: AudioContext | null = null;
  private wanted = false;
  /** Somebody looks at the page. */
  private watched = document.hasFocus();
  private allowed = false;
  private broken = false;
  private wasHeard = false;
  private resting = 0;
  private opening = 0;

  constructor(private readonly events: SpeakerEvents) {
    for (const name of GESTURES) window.addEventListener(name, this.used, { capture: true });
    window.addEventListener('focus', this.cameBack);
    window.addEventListener('blur', this.left);
    document.addEventListener('visibilitychange', this.settle);
  }

  /** It runs, so its clock does too. */
  get isRunning(): boolean {
    return this.wasHeard && this.context?.state === 'running';
  }

  /** `isAllowed`: the player has not switched the sound off. */
  allow(isAllowed: boolean): void {
    this.allowed = isAllowed;
    this.settle();
  }

  /** There is something to hear, or not. */
  want(isWanted: boolean): void {
    if (isWanted === this.wanted) return;
    this.wanted = isWanted;
    this.settle();
  }

  dispose(): void {
    for (const name of GESTURES) window.removeEventListener(name, this.used, { capture: true });
    window.removeEventListener('focus', this.cameBack);
    window.removeEventListener('blur', this.left);
    document.removeEventListener('visibilitychange', this.settle);
    clearTimeout(this.resting);
    clearTimeout(this.opening);
    void this.context?.close().catch(ignore);
  }

  private readonly used = (): void => {
    if (this.context) this.touched();
    else this.opening ||= window.setTimeout(this.touched, LATER);
  };

  /** Not before the player has done something: only then a browser lets a page make sounds. */
  readonly touched = (): void => {
    this.watched = true;
    if (!this.allowed || this.broken) return;
    if (!this.context) {
      try {
        this.context = new AudioContext({ latencyHint: 'interactive' });
        this.events.opened(this.context);
      } catch {
        // An old browser, or one in which somebody has forbidden it.
        this.context = null;
        this.broken = true;
        return;
      }
    }
    this.settle();
  };

  private readonly cameBack = (): void => {
    this.watched = true;
    this.settle();
  };

  private readonly left = (): void => {
    this.watched = false;
    this.settle();
  };

  private readonly settle = (): void => {
    const { context } = this;
    if (!context) return;
    const isHeard = this.allowed && this.wanted && this.watched && !document.hidden;
    if (isHeard) {
      clearTimeout(this.resting);
      // It may say no, for example without any loudspeaker. The game goes on in silence.
      if (context.state !== 'running') context.resume().catch(ignore);
    }
    if (isHeard !== this.wasHeard) this.events.heard(isHeard);
    this.wasHeard = isHeard;
    if (!isHeard) this.rest(context);
  };

  /** An open loudspeaker costs a little, also when it is silent. */
  private rest(context: AudioContext): void {
    clearTimeout(this.resting);
    this.resting = window.setTimeout(() => context.suspend().catch(ignore), FADES);
  }
}

const ignore = (): void => {};
