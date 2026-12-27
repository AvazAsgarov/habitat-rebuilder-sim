/** The replay: which clips are in its list, where it begins, how fast it runs and who looks. */
import { REPLAY_KEYS, SPEED_KEYS, type ReplaySpeed } from '../control';
import { biggest, lastMistake, scoresAt, type Clip } from '../modes/clips';
import type { ModeDefinition, Moment } from '../modes/types';
import { CAMERAS } from '../progress';
import type { CameraMode } from '../progress/types';
import type { GameView, ReplayCamera } from '../render/types';
import type { SoundView } from '../sound/types';
import type { Team } from '../spec/field';
import type { GameUi, ReplayActions } from '../ui/types';
import { Playback } from './playback';
import { hasSpot, Projector, type Seen } from './projector';
import type { FromWorker, ToWorker } from './protocol';
import { SpotWalker } from './spot-walk';

type Review = Extract<FromWorker, { type: 'review' }>;

/** Without a clip worth showing, the replay begins this many seconds before the end. */
const LAST_SECONDS = 5;
/** Milliseconds. After a longer break the replay does not try to catch up. */
const BREAK = 100;

/** Who wants to see the replay, and of which match. */
interface Audience {
  readonly mode: ModeDefinition;
  /** The first player's. */
  readonly team: Team;
  /** Whose last mistake it begins with. Null between two friends if neither of them asked for it. */
  readonly mistakeOf: Team | null;
  /** From where the clips of each team are seen when the camera is not at their spot. */
  readonly cameraOf: (team: Team) => CameraMode;
  /** For a match in which only bots drive: it begins at this second and not with a clip. */
  readonly watchFrom?: number;
}

export class ReplayRoom implements ReplayActions {
  private playback: Playback | null = null;
  private clips: readonly Clip[] = [];
  private moments: readonly Moment[] = [];
  /** Only the clips of this team are in the list. */
  private team: Team | null = null;
  private speed: ReplaySpeed = 1;
  private readonly projector: Projector;
  private camera: ReplayCamera = 'spot';
  private cameraOf: Audience['cameraOf'] = () => 'driver';
  /** The first player's. */
  private player: Team = 'blue';
  private readonly walker = new SpotWalker((walk) => this.view().walk(walk));
  private lastMs = NaN;

  constructor(
    private readonly ui: GameUi,
    private readonly view: () => GameView,
    send: (message: ToWorker) => void,
    private readonly sound: Pick<SoundView, 'show' | 'pause'>,
  ) {
    this.projector = new Projector(view, sound, send, () => (this.camera = 'spot'));
  }

  /** Begins with the last thing that somebody did wrong, else with what counted most. */
  open({ clips, moments, start, end }: Review, audience: Audience): void {
    const { mode, team, mistakeOf, cameraOf, watchFrom } = audience;
    const { drill, opponent, seconds } = mode;
    // Points decide nothing in a drill. A penalty still matters.
    this.clips = drill ? clips.filter(({ kind }) => kind === 'penalty') : clips;
    this.moments = moments;
    this.team = null;
    this.playback = new Playback({ start, end });
    this.playback.speed = this.speed;
    this.projector.reset();
    this.cameraOf = cameraOf;
    this.player = team;
    this.lastMs = NaN;
    const isDrill = drill !== undefined;
    const isDuel = opponent !== undefined && !isDrill;
    this.ui.openReplay({
      clips: this.clips,
      moments,
      start,
      end,
      team,
      seconds,
      isDuel,
      isDrill,
      isFriends: watchFrom !== undefined || (isDuel && opponent === 'friend'),
    });
    const first = lastMistake(this.clips, mistakeOf) ?? biggest(this.clips);
    if (first && watchFrom === undefined) return this.show(first);
    this.lookFrom(this.matchCamera);
    this.playback.seek(watchFrom ?? end - LAST_SECONDS);
    this.playback.toggle();
  }

  close(): void {
    this.playback = null;
    this.walker.letGo();
  }

  /** Every clip begins at its spot, whatever camera was chosen for the one before. */
  show(clip: Clip): void {
    this.playback?.show(clip);
    if (hasSpot(clip)) this.projector.open(clip);
    else this.lookFrom(this.matchCamera);
  }

  /** Each of two friends can look at their own clips. The picture goes on if it shows one of them. */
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
    else return this.camera === 'spot' && this.walker.press(code);
    return true;
  }

  release(code: string): void {
    this.walker.release(code);
  }

  /** Nobody can hold a key while the page has no focus. */
  letGo(): void {
    this.walker.letGo();
  }

  /** Call it before every picture. */
  draw(nowMs: number): void {
    const { playback } = this;
    if (!playback) return;
    const passed = Number.isNaN(this.lastMs) ? 0 : nowMs - this.lastMs;
    this.lastMs = nowMs;
    const { projector } = this;
    // Far away from its clip there is nothing to see at the spot.
    if (this.camera === 'spot' && !projector.isOpening && !this.spot)
      this.lookFrom(this.matchCamera);
    if (!projector.isOpening) playback.advance(Math.min(passed, BREAK) / 1000);
    const { time, isPlaying, speed } = playback;
    projector.ask(time);
    this.sound.pause(!isPlaying);
    const { camera, clip } = this;
    this.ui.drawReplay({ time, clip, isPlaying, speed, camera, only: this.team });
  }

  receive(seen: Seen): void {
    const { playback, projector, moments } = this;
    if (!playback) return;
    // The scoreboard in the hall changes together with the score of the replay.
    const scores = scoresAt(seen.status.scores, moments, seen.time);
    const status = { ...seen.status, scores };
    projector.receive({ ...seen, status }, playback.speed, () => this.clip);
  }

  /** Whose clip it is. Without one it is whoever was chosen, or else the first player. */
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

  /** The camera has a spot to go to as long as a chosen clip is on. */
  private get spot(): Clip | null {
    const clip = this.playback?.clip;
    return clip && hasSpot(clip) ? clip : null;
  }

  /** The chosen clip. Whoever watches on without one gets the ruling as soon as it was made. */
  private get clip(): Clip | null {
    if (!this.playback) return null;
    const { clip, time } = this.playback;
    const made = this.clips.filter((one) => one.time <= time && time < one.to);
    return clip ?? made.sort((one, other) => other.time - one.time)[0] ?? null;
  }

  private get list(): readonly Clip[] {
    return this.clips.filter(({ team }) => this.team === null || team === this.team);
  }

  /** The next clip of the list. After the last one comes the first. */
  private walk(direction: 1 | -1): void {
    const { list, clip } = this;
    const outside = direction > 0 ? -1 : list.length;
    const at = clip && list.includes(clip) ? list.indexOf(clip) : outside;
    const next = list[(at + direction + list.length) % list.length];
    if (next) this.show(next);
  }
}
