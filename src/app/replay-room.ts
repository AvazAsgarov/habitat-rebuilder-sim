/** Shows a match again: it asks the worker for one picture of the past after the other. */
import { REPLAY_KEYS, SPEED_KEYS, type ReplaySpeed } from '../control';
import { lastMistake, type Clip } from '../modes/clips';
import type { ModeDefinition, SessionStatus } from '../modes/types';
import type { GameView } from '../render/types';
import type { Team } from '../spec/field';
import type { GameUi, ReplayActions } from '../ui/types';
import { Playback } from './playback';
import type { FromWorker, ToWorker } from './protocol';

type Review = Extract<FromWorker, { type: 'review' }>;
type Seen = Extract<FromWorker, { type: 'scene' }>;

/** Without a scene worth showing, the replay begins this many seconds before the end. */
const LAST_SECONDS = 5;
/** Milliseconds. After a longer break the replay does not try to catch up. */
const BREAK = 100;

export class ReplayRoom implements ReplayActions {
  private playback: Playback | null = null;
  private clips: readonly Clip[] = [];
  private speed: ReplaySpeed = 1;
  /** The time of the picture that was asked for last. */
  private asked: number | null = null;
  /** The worker still looks for it. */
  private waiting = false;
  private status: SessionStatus | null = null;
  private lastMs = NaN;

  constructor(
    private readonly ui: GameUi,
    private readonly view: GameView,
    private readonly send: (message: ToWorker) => void,
  ) {}

  /** Begins with the last thing that this team did wrong, else with what counted most. */
  open(
    { clips, start, end }: Review,
    team: Team,
    { drill, opponent, seconds }: ModeDefinition,
  ): void {
    // Points decide nothing in a drill. A penalty still matters.
    this.clips = drill ? clips.filter(({ kind }) => kind === 'penalty') : clips;
    this.playback = new Playback({ start, end });
    this.playback.speed = this.speed;
    this.asked = null;
    this.waiting = false;
    this.status = null;
    this.lastMs = NaN;
    const isDrill = drill !== undefined;
    const isDuel = opponent !== undefined && !isDrill;
    this.ui.openReplay({ clips: this.clips, start, end, team, seconds, isDuel, isDrill });
    const first = lastMistake(this.clips, team) ?? this.clips[0];
    if (first) return this.show(first);
    this.playback.seek(end - LAST_SECONDS);
    this.playback.toggle();
  }

  close(): void {
    this.playback = null;
  }

  show(clip: Clip): void {
    this.playback?.show(clip);
  }

  toggle(): void {
    this.playback?.toggle();
  }

  again(): void {
    this.playback?.again();
  }

  step(direction: 1 | -1): void {
    this.playback?.step(direction);
  }

  seek(time: number): void {
    this.playback?.seek(time);
  }

  setSpeed(speed: ReplaySpeed): void {
    this.speed = speed;
    if (this.playback) this.playback.speed = speed;
  }

  /** True when the key belongs to the replay. Held down, only the single pictures go on. */
  press(code: string, isRepeat: boolean): boolean {
    if (code === REPLAY_KEYS.earlier) this.step(-1);
    else if (code === REPLAY_KEYS.later) this.step(1);
    else if (isRepeat) return Object.values<string>(REPLAY_KEYS).includes(code);
    else if (code === REPLAY_KEYS.play) this.toggle();
    else if (code === REPLAY_KEYS.again) this.again();
    else if (code === REPLAY_KEYS.previous) this.walk(-1);
    else if (code === REPLAY_KEYS.next) this.walk(1);
    else if (code in SPEED_KEYS) this.setSpeed(SPEED_KEYS[code as keyof typeof SPEED_KEYS]);
    else return false;
    return true;
  }

  /** Call it before every picture. */
  draw(nowMs: number): void {
    const { playback } = this;
    if (!playback) return;
    const passed = Number.isNaN(this.lastMs) ? 0 : nowMs - this.lastMs;
    this.lastMs = nowMs;
    playback.advance(Math.min(passed, BREAK) / 1000);
    const { time, isPlaying, speed } = playback;
    if (!this.waiting && time !== this.asked) {
      this.asked = time;
      this.waiting = true;
      this.send({ type: 'look', time });
    }
    this.ui.drawReplay({ time, clip: this.clip, isPlaying, speed, status: this.status });
  }

  receive({ scene, status }: Seen): void {
    if (!this.playback) return;
    this.waiting = false;
    this.status = status;
    this.view.push(scene, status, performance.now());
  }

  /** The chosen scene. Whoever watches on without one gets the ruling as soon as it was made. */
  private get clip(): Clip | null {
    if (!this.playback) return null;
    const { clip, time } = this.playback;
    const made = this.clips.filter((one) => one.time <= time && time < one.to);
    return clip ?? made.sort((one, other) => other.time - one.time)[0] ?? null;
  }

  /** The next scene of the list. After the last one comes the first. */
  private walk(direction: 1 | -1): void {
    const { clips, clip } = this;
    const at = clip ? clips.indexOf(clip) : direction > 0 ? -1 : clips.length;
    const next = clips[(at + direction + clips.length) % clips.length];
    if (next) this.show(next);
  }
}
