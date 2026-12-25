/** The clock of a replay: where the picture stands, how fast it runs and where it stops by itself. */
import type { ReplaySpeed } from '../control';
import type { Clip, Span } from '../modes/clips';
import { clamp } from '../shared/math';

/** Recorded pictures in a second. */
const PICTURES = 60;
/**
 * Seconds in front of the screen from the first picture of a scene to its decision. In slow motion
 * that is less of the match: nobody wants to wait half a minute for a hit.
 */
const LEAD_IN = 2;
/** Forgives rounding when times are compared. */
const SMALL = 1e-6;

export class Playback {
  speed: ReplaySpeed = 1;
  private at: number;
  private playing = false;
  private scene: Clip | null = null;

  constructor(private readonly span: Span) {
    this.at = span.end;
  }

  get time(): number {
    return this.at;
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  /** The scene that is shown, as long as the picture stays within it. */
  get clip(): Clip | null {
    return this.scene;
  }

  /** Plays up to the decision and stops there. When there are several, none is left out. */
  show(clip: Clip): void {
    this.scene = clip;
    this.at = Math.max(clip.from, clip.first - LEAD_IN * this.speed);
    this.playing = true;
  }

  /** The scene from its beginning, or what was to be seen just now. */
  again(): void {
    if (this.scene) return this.show(this.scene);
    this.at = Math.max(this.span.start, this.at - LEAD_IN * this.speed);
    this.playing = true;
  }

  /** Stops, or goes on. At the end of a scene or of the recording it starts again. */
  toggle(): void {
    if (this.playing) this.playing = false;
    else if (this.scene && this.at >= this.scene.to - SMALL) this.show(this.scene);
    else {
      if (this.at >= this.span.end - SMALL) this.at = this.span.start;
      this.playing = true;
    }
  }

  /** To any moment. The picture stands still there. */
  seek(time: number): void {
    this.at = clamp(time, this.span.start, this.span.end);
    this.playing = false;
    if (this.scene && (this.at < this.scene.from || this.at > this.scene.to)) this.scene = null;
  }

  /** One picture on or back. The decision may lie between two of them, and no step jumps over it. */
  step(direction: 1 | -1): void {
    const shown = this.at * PICTURES;
    const picture =
      direction > 0
        ? Math.floor(shown + SMALL * PICTURES) + 1
        : Math.ceil(shown - SMALL * PICTURES) - 1;
    const next = picture / PICTURES;
    const decision = this.scene?.time ?? this.at;
    const isAhead = (decision - this.at) * direction > SMALL;
    this.seek(isAhead && (next - decision) * direction > 0 ? decision : next);
  }

  /** Lets time pass. It never runs over the decision of a scene, nor over its end. */
  advance(seconds: number): void {
    if (!this.playing) return;
    const { scene, span } = this;
    const stop = !scene ? span.end : this.at < scene.time - SMALL ? scene.time : scene.to;
    this.at += seconds * this.speed;
    if (this.at < stop - SMALL) return;
    this.at = stop;
    this.playing = false;
  }
}
