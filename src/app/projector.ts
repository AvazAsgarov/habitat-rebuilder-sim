/**
 * Fetches pictures of the past from the worker, one question at a time, and puts them on the screen.
 * The replay and a match to judge both use it.
 */
import type { ReplaySpeed } from '../control';
import type { Clip } from '../modes/clips';
import type { GameView } from '../render/types';
import type { SoundView } from '../sound/types';
import type { FromWorker, ToWorker } from './protocol';

export type Seen = Extract<FromWorker, { type: 'scene' }>;

/** The picture shows the decision of a scene when it is this close to it, in seconds. */
const SAME = 1e-3;

/** What the worker looks for: the next picture, or first of all the spot of a scene. */
interface Question {
  readonly time: number;
  readonly spotOf: Clip | null;
}

export class Projector {
  /** The time of the picture that was asked for last. */
  private asked: number | null = null;
  /** The worker still looks for it. */
  private waiting: Question | null = null;
  /** The camera has to know where this scene ends before it can choose its place. */
  private opening: Clip | null = null;

  constructor(
    private readonly view: () => GameView,
    private readonly sound: Pick<SoundView, 'show'>,
    private readonly send: (message: ToWorker) => void,
    /** The camera is at the spot of a scene now. */
    private readonly opened: () => void,
  ) {}

  /** Another recording, or none. */
  reset(): void {
    this.asked = null;
    this.waiting = null;
    this.opening = null;
  }

  /** The next picture belongs to this scene. */
  open(clip: Clip): void {
    this.opening = clip;
  }

  /** The time of a scene waits until its camera has its place. */
  get isOpening(): boolean {
    return this.opening !== null;
  }

  /** A scene is closed. The picture is asked for once more, also when it has the same time. */
  forget(): void {
    this.asked = null;
  }

  /** Call it before every picture. One question at a time, and none twice. */
  ask(time: number): void {
    const { opening } = this;
    if (this.waiting || (!opening && time === this.asked)) return;
    this.asked = opening ? null : time;
    this.waiting = { time: opening?.time ?? time, spotOf: opening };
    this.send({ type: 'look', time: this.waiting.time });
  }

  /**
   * `speed`: how fast the pictures follow each other, for the sound. `shown`: the scene that they
   * belong to now. In its decision it gets its light.
   */
  receive({ scene, status }: Seen, speed: ReplaySpeed, shown: () => Clip | null): void {
    if (!this.waiting) return;
    const { spotOf, time } = this.waiting;
    this.waiting = null;
    if (spotOf) {
      // Somebody who walks through the scenes fast has left this one already.
      if (spotOf !== this.opening) return;
      this.opening = null;
      this.view().lookAt(spotOf, scene);
      return this.opened();
    }
    this.view().show(scene, status);
    this.sound.show(scene, status, time, speed);
    const clip = shown();
    const isDecision = clip !== null && hasSpot(clip) && Math.abs(time - clip.time) < SAME;
    this.view().mark(isDecision ? clip : null);
  }
}

/** Whoever goes ahead because the other team lost points did nothing that could be shown. */
export const hasSpot = ({ kind, pieces, at }: Clip): boolean =>
  at !== null && (kind === 'penalty' || pieces.length > 0);
