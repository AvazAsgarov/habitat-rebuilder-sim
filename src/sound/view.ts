/** Listens to a match and plays it. What it hears comes from the ears, how it sounds from the voices. */
import type { ReplaySpeed } from '../control';
import type { Moment, SessionStatus } from '../modes/types';
import type { Volume } from '../progress/types';
import { getRobot } from '../robots';
import type { RobotDefinition } from '../robots/types';
import { clamp, type Vec3 } from '../shared/math';
import type { SceneFrame, WorldSetup } from '../sim/types';
import { FIELD_SIZE, START_POSES, type Team } from '../spec/field';
import { Announcer, Queue, type Call } from './ears/announcer';
import { LoadEar } from './ears/load';
import { PieceEars } from './ears/piece-ears';
import { directionOf, STRIDE } from './ears/places';
import { onceCrashed, RobotEars, type Blow } from './ears/robot-ears';
import { emptyKit, fill } from './kit';
import { blowDb, FAR_DB, KNOCK_FORCE, SIGNAL_DB, TAPE_DB } from './levels';
import { KIT_DB, type Made } from './make';
import { fromDb } from './make/dsp';
import type { Signal } from './make/signals';
import { Speaker } from './speaker';
import type { Listeners, SoundView } from './types';
import { CrowdVoice } from './voices/crowd-voice';
import { Desk } from './voices/desk';
import { RobotVoice, type VoiceKit } from './voices/robot-voice';
import { Shots } from './voices/shots';

/** Sounds at the same time. More than this nobody can tell apart. */
const KNOCKS_AT_ONCE = 12;
const SIGNALS_AT_ONCE = 6;
/** Seconds. On a fast screen not every picture brings something new. */
const SOONEST = 0.011;
/** Seconds. After a longer break, what was before says nothing about the speed of anything. */
const BREAK = 0.25;
/** Milliseconds without a picture after which the loudspeaker rests. Until then the hall rings on. */
const RESTS = 2500;
/** How far to the side the robot of each of two players is, from 0 to 1. */
const SEATS = 0.34;
/** How far to the side something at the wall of the field is, for one player. */
const WIDE = 0.55;
/** The own robot stays near the middle: the camera is always with it. */
const OWN = 0.2;
/**
 * A robot in slow motion sounds lower, like a tape. At an eighth of the speed that would be three
 * octaves, and small loudspeakers could not play it. So the pitch goes down only this much of the way.
 */
const TAPE = 0.6;

/** The note at which the player hears the volume, and the milliseconds that it takes. */
const EXAMPLE: Signal = 'block-2';
const TRIES = 1200;

interface Match {
  readonly listeners: Listeners;
  readonly robots: readonly {
    readonly team: Team;
    readonly definition: RobotDefinition;
    readonly ears: RobotEars;
    readonly load: LoadEar;
    /** The part that carries the hand. */
    readonly hand: number;
  }[];
  readonly pieces: PieceEars;
  readonly announcer: Announcer;
  /** How much of each robot is broken. */
  broken: Partial<Record<Team, number>>;
}

/** What makes the sounds beside the page. A test may put something else here. */
export interface SoundSource {
  /** `take` gets one sound after the other. */
  sounds(rate: number, take: (made: Made) => void): void;
  crowd(): void;
  dispose(): void;
}

export class Sound implements SoundView {
  private readonly speaker: Speaker;
  private readonly kit = emptyKit();
  private readonly queue = new Queue();
  private desk: Desk | null = null;
  private knocks: Shots | null = null;
  private signals: Shots | null = null;
  private crowd: CrowdVoice | null = null;
  /** The spectators are being made. */
  private hasAsked = false;
  private voices: readonly RobotVoice[] = [];
  private match: Match | null = null;
  private paused = false;
  /** Time of the last picture that was listened to: on the clock of the match, and on that of the page. */
  private time = NaN;
  private atMs = NaN;
  private lastMs = 0;
  private resting = 0;
  private takes = 0;
  /** A note plays that lets the player hear the volume. */
  private trying = 0;

  constructor(
    private volume: Volume,
    private readonly source: SoundSource,
  ) {
    this.speaker = new Speaker({
      opened: (context) => this.open(context),
      heard: (isHeard) => (isHeard ? this.wake() : this.desk?.open(false)),
    });
    this.speaker.allow(volume > 0);
  }

  load(setup: WorldSetup, listeners: Listeners): void {
    this.silence();
    this.queue.clear();
    this.paused = false;
    const robots = setup.robots.map(({ team, robotId }) => {
      const definition = getRobot(robotId);
      const hand = definition.parts.findIndex(({ id }) => id === definition.gripper.part);
      const ears = new RobotEars(definition);
      return { team, definition, ears, load: new LoadEar(), hand };
    });
    this.match = {
      listeners,
      robots,
      pieces: new PieceEars(setup.pieces.map(({ kind }) => kind)),
      announcer: new Announcer(listeners.players),
      broken: {},
    };
    for (const voice of this.voices) voice.stop();
    this.voices = [];
    this.crowd?.stop();
    this.crowd = null;
    this.seat();
  }

  push(scene: SceneFrame, status: SessionStatus, atMs: number): void {
    if (this.paused || !this.match || !this.isPlaying()) return;
    const { phase, elapsed } = status;
    const calls = this.match.announcer.follow(status);
    this.say(calls);
    // Only during play the clock of the match is that of the world.
    const passed = phase === 'running' ? elapsed - this.time : (atMs - this.atMs) / 1000;
    if (passed >= 0 && passed < SOONEST) return;
    [this.time, this.atMs] = [elapsed, atMs];
    this.hear(scene, status, passed, 1);
  }

  show(scene: SceneFrame, status: SessionStatus, time: number, speed: ReplaySpeed): void {
    if (this.paused || !this.match || !this.isPlaying()) return;
    const passed = time - this.time;
    if (passed >= 0 && passed < SOONEST * speed) return;
    this.time = time;
    this.hear(scene, status, passed, speed);
  }

  celebrate(moments: readonly Moment[]): void {
    if (moments.length === 0 || this.paused || !this.match || !this.speaker.isRunning) return;
    this.say(this.match.announcer.tell(moments));
  }

  pause(paused: boolean): void {
    if (paused === this.paused) return;
    this.paused = paused;
    if (paused) this.silence();
  }

  setVolume(volume: Volume): void {
    if (volume === this.volume) return;
    this.volume = volume;
    this.speaker.allow(volume > 0);
    this.desk?.setVolume(volume);
    if (volume === 0) return;
    // The click that chose it is as good as the first one.
    this.speaker.touched();
    this.try();
  }

  dispose(): void {
    clearTimeout(this.resting);
    clearTimeout(this.trying);
    this.speaker.dispose();
    this.source.dispose();
  }

  /** The first click: from now on there may be sound. */
  private open(context: AudioContext): void {
    this.desk = new Desk(context, this.volume);
    this.knocks = new Shots(context, this.desk.knocks, KNOCKS_AT_ONCE);
    this.signals = new Shots(context, this.desk.signals, SIGNALS_AT_ONCE);
    this.source.sounds(context.sampleRate, (made) => this.take(made));
    this.seat();
  }

  private take(made: Made): void {
    fill(this.kit, made);
    if (made.kind === 'hall') this.desk?.setHall(this.kit.hall!);
    if (made.kind === 'body' || made.kind === 'crowd') this.seat();
    // The first click of all may have been the one that chose the volume.
    if (made.kind === 'signal' && made.name === EXAMPLE && this.trying) this.sayExample();
  }

  /** What was cut off before the break does not go on after it. */
  private wake(): void {
    this.knocks?.stop();
    this.signals?.stop();
    this.desk?.open(true);
  }

  /** Gives every robot its voice, as soon as there are robots and sounds. */
  private seat(): void {
    const { desk, kit, match } = this;
    if (!desk || !match) return;
    const { players, crowd } = match.listeners;
    if (this.voices.length === 0 && kit.hiss && kit.wander && kit.bodies) {
      this.voices = match.robots.map(
        ({ team, definition }, seat) =>
          new RobotVoice(desk, definition, kit as VoiceKit, {
            seat,
            isFar: !players.includes(team),
          }),
      );
    }
    if (!crowd || this.crowd) return;
    if (kit.crowd) this.crowd = new CrowdVoice(desk.ctx, kit.crowd, desk.signals);
    else if (!this.hasAsked) this.source.crowd();
    this.hasAsked = true;
  }

  /** Pictures come, so there is something to hear. False until the loudspeaker runs. */
  private isPlaying(): boolean {
    this.lastMs = performance.now();
    if (!this.resting) this.resting = window.setTimeout(this.rest, RESTS);
    this.speaker.want(true);
    if (this.speaker.isRunning) return true;
    // What happens until then is not caught up later.
    this.time = NaN;
    this.match?.announcer.forget();
    return false;
  }

  private readonly rest = (): void => {
    this.resting = 0;
    const left = this.lastMs + RESTS - performance.now();
    if (left > 0) this.resting = window.setTimeout(this.rest, left);
    else if (!this.trying) this.speaker.want(false);
  };

  private silence(): void {
    clearTimeout(this.resting);
    this.resting = 0;
    this.time = NaN;
    this.desk?.hushRobots();
    if (!this.trying) this.speaker.want(false);
  }

  /** One note at the new volume, also while a match is paused. */
  private try(): void {
    clearTimeout(this.trying);
    this.trying = window.setTimeout(() => {
      this.trying = 0;
      if (this.paused || !this.resting) this.speaker.want(false);
    }, TRIES);
    this.speaker.want(true);
    this.sayExample();
  }

  private sayExample(): void {
    this.queue.clear();
    this.say([{ signal: EXAMPLE, whose: null, isFar: false }]);
  }

  private hear(scene: SceneFrame, status: SessionStatus, passed: number, speed: number): void {
    const { match, desk } = this;
    if (!match || !desk) return;
    const { robots, pieces } = match;
    const isNew = !(passed > 0 && passed < BREAK);
    const dt = isNew ? 0 : passed;
    if (isNew) {
      for (const { ears, load } of robots) {
        ears.forget();
        load.forget();
      }
      pieces.forget();
      match.broken = {};
    }
    const now = desk.ctx.currentTime;
    const pitch = speed ** TAPE;
    const blows: Blow[] = [];
    const hands: Vec3[] = [];
    robots.forEach(({ team, definition, ears, load, hand }, i) => {
      const values = scene.robots[i]!;
      const others = scene.robots.filter((_, k) => k !== i);
      const noise = ears.hear(values, dt, others);
      const told = [status.robot, status.friend].find((one) => one?.team === team);
      const effort = load.hear(noise, dt, told?.current);
      this.voices[i]?.set(noise, effort, this.panOf(team, noise.x, OWN), pitch, now);
      blows.push(...noise.blows);
      const reach = directionOf(values, hand, definition.gripper.toolPoint);
      const at = hand * STRIDE;
      hands.push([values[at]! + reach[0], values[at + 1]! + reach[1], values[at + 2]! + reach[2]]);
      const broken = status.damage?.[team]?.broken.length ?? 0;
      if (broken > (match.broken[team] ?? broken)) {
        blows.push({ name: 'snap', speed: 1, x: noise.x });
      }
      match.broken[team] = broken;
    });
    blows.push(...pieces.hear(scene.pieces, dt, hands));
    desk.keepRobots();
    for (const blow of onceCrashed(blows)) this.strike(blow, pitch);
  }

  private strike({ name, speed, x }: Blow, pitch: number): void {
    const { desk, knocks, kit } = this;
    const db = blowDb(name, speed);
    const takes = kit.knocks[name];
    if (!desk || !knocks || !takes || db === null) return;
    this.takes += 1;
    knocks.play({
      buffer: takes[this.takes % takes.length]!,
      at: desk.ctx.currentTime,
      gain: fromDb(db - KIT_DB + TAPE_DB * Math.log2(pitch)),
      pan: this.panOf(null, x, WIDE),
      // Never twice the same.
      rate: pitch * (0.95 + 0.1 * ((this.takes * 0.618) % 1)),
      bright: 1200 + 12000 * clamp(speed / KNOCK_FORCE[name].at, 0, 1) ** 1.5,
    });
  }

  private say(calls: readonly Call[]): void {
    const { desk, signals, kit } = this;
    if (!desk || !signals || calls.length === 0) return;
    for (const { signal, whose, isFar, at } of this.queue.plan(calls, desk.ctx.currentTime)) {
      const buffer = kit.signals[signal];
      const db = SIGNAL_DB[signal] + (isFar ? FAR_DB : 0);
      if (signal === 'tree' || signal === 'end') this.crowd?.cheer();
      if (!buffer) continue;
      signals.play({ buffer, at, gain: fromDb(db - KIT_DB), pan: this.sideOf(whose) });
    }
  }

  /** A signal sits at the side of the one whom it is for. */
  private sideOf(whose: Team | null): number {
    const { players } = this.match?.listeners ?? { players: [] };
    const at = whose ? players.indexOf(whose) : -1;
    if (players.length > 1) return at < 0 ? 0 : at === 0 ? -SEATS : SEATS;
    return whose && at < 0 ? SEATS * Math.sign(START_POSES[whose].x) : 0;
  }

  /** Where something at this place of the field is heard. */
  private panOf(team: Team | null, x: number, own: number): number {
    const across = x / (FIELD_SIZE / 2);
    const { players } = this.match!.listeners;
    if (team && players.length > 1) return this.sideOf(team) + 0.12 * across;
    return across * (team && players.includes(team) ? own : WIDE);
  }
}
