/** Shows a match again: it asks the worker for one picture of the past after the other. */
import { REPLAY_KEYS, SPEED_KEYS, SPOT_KEYS, type ReplaySpeed } from '../control';
import { biggest, lastMistake, scoresAt, type Clip } from '../modes/clips';
import type { ModeDefinition, Moment } from '../modes/types';
import { CAMERAS } from '../progress';
import type { CameraMode } from '../progress/types';
import type { GameView, ReplayCamera } from '../render/types';
import type { SoundView } from '../sound/types';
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
/** The picture shows the decision of a scene when it is this close to it, in seconds. */
const SAME = 1e-3;

/** What the worker looks for: the next picture, or first of all the spot of a scene. */
interface Question {
  readonly time: number;
  readonly spotOf: Clip | null;
}

/** Who wants to see the replay, and of which match. */
export interface Audience {
  readonly mode: ModeDefinition;
  /** The first player's. */
  readonly team: Team;
  /** Whose last mistake it begins with. Null between two friends if neither of them asked for it. */
  readonly mistakeOf: Team | null;
  /** From where the scenes of each team are seen when the camera is not at their spot. */
  readonly cameraOf: (team: Team) => CameraMode;
}

export class ReplayRoom implements ReplayActions {
  private playback: Playback | null = null;
  private clips: readonly Clip[] = [];
  private moments: readonly Moment[] = [];
  /** Only the scenes of this team are in the list. */
  private team: Team | null = null;
  private speed: ReplaySpeed = 1;
  /** The time of the picture that was asked for last. */
  private asked: number | null = null;
  /** The worker still looks for it. */
  private waiting: Question | null = null;
  /** The camera has to know where this scene ends before it can choose its place. */
  private opening: Clip | null = null;
  private camera: ReplayCamera = 'spot';
  private cameraOf: Audience['cameraOf'] = () => 'driver';
  /** The first player's. */
  private player: Team = 'blue';
  private readonly held = new Set<string>();
  private lastMs = NaN;

  constructor(
    private readonly ui: GameUi,
    private readonly view: () => GameView,
    private readonly send: (message: ToWorker) => void,
    private readonly sound: Pick<SoundView, 'show' | 'pause'>,
  ) {}

  /** Begins with the last thing that somebody did wrong, else with what counted most. */
  open(
    { clips, moments, start, end }: Review,
    { mode, team, mistakeOf, cameraOf }: Audience,
  ): void {
    const { drill, opponent, seconds } = mode;
    // Points decide nothing in a drill. A penalty still matters.
    this.clips = drill ? clips.filter(({ kind }) => kind === 'penalty') : clips;
    this.moments = moments;
    this.team = null;
    this.playback = new Playback({ start, end });
    this.playback.speed = this.speed;
    this.asked = null;
    this.waiting = null;
    this.opening = null;
    this.cameraOf = cameraOf;
    this.player = team;
    this.lastMs = NaN;
    const isDrill = drill !== undefined;
    const isDuel = opponent !== undefined && !isDrill;
    this.ui.openReplay({
      ...{ clips: this.clips, moments, start, end, team, seconds },
      ...{ isDuel, isFriends: isDuel && opponent === 'friend', isDrill },
    });
    const first = lastMistake(this.clips, mistakeOf) ?? biggest(this.clips);
    if (first) return this.show(first);
    this.lookFrom(this.matchCamera);
    this.playback.seek(end - LAST_SECONDS);
    this.playback.toggle();
  }

  close(): void {
    this.playback = null;
    this.held.clear();
  }

  /** Every scene begins at its spot, whatever camera was chosen for the one before. */
  show(clip: Clip): void {
    this.playback?.show(clip);
    if (hasSpot(clip)) this.opening = clip;
    else this.lookFrom(this.matchCamera);
  }

  /** Each of two friends can look at their own scenes. The picture goes on if it shows one of them. */
  only(team: Team | null): void {
    this.team = team;
    const { clip, list } = this;
    const next = lastMistake(list, team) ?? biggest(list);
    if (clip && list.includes(clip)) return;
    if (next) this.show(next);
    else if (!clip) this.lookFrom(this.matchCamera);
  }

  /** The spot first, then the cameras of the match, round and round. */
  nextCamera(): void {
    if (this.view().letGo()) return;
    const { camera, spot } = this;
    const cameras: readonly ReplayCamera[] = spot ? ['spot', ...CAMERAS] : CAMERAS;
    this.lookFrom(cameras[(cameras.indexOf(camera) + 1) % cameras.length]!);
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
    else if (code === REPLAY_KEYS.play || code === REPLAY_KEYS.playRight) this.toggle();
    else if (code === REPLAY_KEYS.again) this.again();
    else if (code === REPLAY_KEYS.previous) this.walk(-1);
    else if (code === REPLAY_KEYS.next) this.walk(1);
    else if (code in SPEED_KEYS) this.setSpeed(SPEED_KEYS[code as keyof typeof SPEED_KEYS]);
    else if (this.camera === 'spot' && isSpotKey(code)) this.hold(code, true);
    else return false;
    return true;
  }

  release(code: string): void {
    if (this.held.has(code)) this.hold(code, false);
  }

  /** Nobody can hold a key while the page has no focus. */
  letGo(): void {
    [...this.held].forEach((code) => this.hold(code, false));
  }

  /** Call it before every picture. */
  draw(nowMs: number): void {
    const { playback } = this;
    if (!playback) return;
    const passed = Number.isNaN(this.lastMs) ? 0 : nowMs - this.lastMs;
    this.lastMs = nowMs;
    // Far away from its scene there is nothing to see at the spot.
    if (this.camera === 'spot' && !this.opening && !this.spot) this.lookFrom(this.matchCamera);
    const { opening, camera } = this;
    if (!opening) playback.advance(Math.min(passed, BREAK) / 1000);
    const { time, isPlaying, speed } = playback;
    this.sound.pause(!isPlaying);
    if (!this.waiting && opening) this.ask({ time: opening.time, spotOf: opening });
    else if (!this.waiting && time !== this.asked) this.ask({ time, spotOf: null });
    this.ui.drawReplay({ time, clip: this.clip, isPlaying, speed, camera, only: this.team });
  }

  receive({ scene, status }: Seen): void {
    if (!this.playback || !this.waiting) return;
    const { spotOf, time } = this.waiting;
    this.waiting = null;
    if (spotOf) {
      // Somebody who walks through the list fast has left this scene already.
      if (spotOf !== this.opening) return;
      this.opening = null;
      this.camera = 'spot';
      this.view().lookAt(spotOf, scene);
      return;
    }
    // The scoreboard in the hall changes together with the score of the replay.
    this.view().show(scene, { ...status, scores: scoresAt(status.scores, this.moments, time) });
    this.sound.show(scene, status, time, this.playback.speed);
    const { clip } = this;
    const isDecision = clip !== null && hasSpot(clip) && Math.abs(time - clip.time) < SAME;
    this.view().mark(isDecision ? clip : null);
  }

  private ask(question: Question): void {
    this.asked = question.spotOf ? null : question.time;
    this.waiting = question;
    this.send({ type: 'look', time: question.time });
  }

  /** Whose scene it is. Without one it is whoever was chosen, or else the first player. */
  private get watched(): Team {
    return this.clip?.team ?? this.team ?? this.player;
  }

  private get matchCamera(): CameraMode {
    return this.cameraOf(this.watched);
  }

  private lookFrom(camera: ReplayCamera): void {
    this.letGo();
    this.camera = camera;
    this.view().lookFrom(camera, this.watched);
  }

  private hold(code: string, isDown: boolean): void {
    if (isDown) this.held.add(code);
    else this.held.delete(code);
    const way = (more: string, less: string): number =>
      Number(this.held.has(more)) - Number(this.held.has(less));
    this.view().walk({
      right: way(SPOT_KEYS.right, SPOT_KEYS.left),
      up: way(SPOT_KEYS.higher, SPOT_KEYS.lower),
      nearer: way(SPOT_KEYS.nearer, SPOT_KEYS.back),
    });
  }

  /** The camera has a spot to go to as long as a chosen scene is on. */
  private get spot(): Clip | null {
    const clip = this.playback?.clip;
    return clip && hasSpot(clip) ? clip : null;
  }

  /** The chosen scene. Whoever watches on without one gets the ruling as soon as it was made. */
  private get clip(): Clip | null {
    if (!this.playback) return null;
    const { clip, time } = this.playback;
    const made = this.clips.filter((one) => one.time <= time && time < one.to);
    return clip ?? made.sort((one, other) => other.time - one.time)[0] ?? null;
  }

  private get list(): readonly Clip[] {
    return this.clips.filter(({ team }) => this.team === null || team === this.team);
  }

  /** The next scene of the list. After the last one comes the first. */
  private walk(direction: 1 | -1): void {
    const { list, clip } = this;
    const outside = direction > 0 ? -1 : list.length;
    const at = clip && list.includes(clip) ? list.indexOf(clip) : outside;
    const next = list[(at + direction + list.length) % list.length];
    if (next) this.show(next);
  }
}

/** Whoever goes ahead because the other team lost points did nothing that could be shown. */
const hasSpot = ({ kind, pieces, at }: Clip): boolean =>
  at !== null && (kind === 'penalty' || pieces.length > 0);

const isSpotKey = (code: string): boolean => Object.values<string>(SPOT_KEYS).includes(code);
