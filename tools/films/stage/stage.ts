/**
 * The film stage: plays a real match, holds a camera of its own into it and takes one picture after
 * the other. It uses the picture and the display of the simulator as they are and changes nothing in
 * them: the camera and the positions are handed in from outside.
 */
import { clock, layout } from './clock';
import { BUILDING_PLANS } from '../../../src/control/bot';
import type { ReplaySpeed } from '../../../src/control';
import type { PlanRun } from '../../../src/modes/lab';
import type { MatchResult, SessionStatus, SessionUpdate } from '../../../src/modes/types';
import type { BestRun } from '../../../src/progress/best-runs';
import type { Settings } from '../../../src/progress/types';
import { DEFAULT_SETTINGS } from '../../../src/progress';
import type { CameraPose } from '../../../src/render/cameras';
import type { FrameBlender } from '../../../src/render/frames';
import { boxOf } from '../../../src/render/inset';
import type { Covered, Edges, ViewOptions } from '../../../src/render/types';
import { View } from '../../../src/render/view';
import { blend, blendDents } from '../../../src/replay/blend';
import { ROBOTS } from '../../../src/robots';
import { MEASURED } from '../../../src/robots/measured';
import { hasSpectators, MODES } from '../../../src/modes';
import { EDITION } from '../../../src/replay';
import { add, dot, length, scale, sub, type Vec3 } from '../../../src/shared/math';
import { cross } from '../../../src/shared/transform';
import type { SceneFrame } from '../../../src/sim/types';
import type { Team } from '../../../src/spec/field';
import type { RuleId } from '../../../src/spec/rules';
import { createGameUi } from '../../../src/ui';
import { wipe } from '../../../src/ui/parts/wipe';
import type { ShownRobot, UiActions } from '../../../src/ui/types';
import { LastTree } from '../../../src/app/last-tree';
import { Race } from '../../../src/app/race';
import type { SoundView } from '../../../src/sound';
import type { ToWorker } from '../../../src/app/protocol';
import { ReplayRoom } from '../../../src/app/replay-room';
import { version } from '../../../package.json';
import { CUT_OFF, watcher } from '../inside';
import type { Shot } from './camera';
import { Beginner } from './beginner';
import { NOWHERE, planned, Rehearsal, seenIn, type Planned, type Seen } from './cues';
import { dayAfter } from './day';
import { FilmKeys } from './keys';
import { Lens } from './lens';
import { playLab } from './lab';
import { NOBODY, pageOf, type Page } from './pages';
import { foeOf, Play, RATE, roundOf, type Game } from './play';
import { Referee, type Presses } from './referee';
import { SCENES } from './scenes';
import { FPS, USUAL, type Take } from './take';
import { murmur, record, Script, textOf } from './tape';

type Shown = Pick<FrameBlender<SessionStatus>, keyof FrameBlender<SessionStatus>>;

/** Shows exactly the moment that the film wants, between two steps of the physics. */
class Moments implements Shown {
  private from: SceneFrame | null = null;
  private to: SceneFrame | null = null;
  private shown: SceneFrame | null = null;
  /** What the picture shows besides the bodies: the marks of a drill, and hands on a robot. */
  note: SessionStatus | undefined;

  /** The next step of the physics. */
  push(scene: SceneFrame, _atMs: number, _clockMs?: number | null, note?: SessionStatus): void {
    const { pieces, robots, dents } = scene;
    this.from = this.to;
    this.to = {
      pieces: pieces.slice(),
      robots: robots.map((values) => values.slice()),
      ...(dents && { dents: dents.slice() }),
    };
    if (this.from?.robots.length !== robots.length) this.from = this.to;
    this.note = note;
  }
  set(scene: SceneFrame, note?: SessionStatus): void {
    this.shown = scene;
    this.note = note;
  }
  /** A new match begins, or a replay is over. */
  reset(): void {
    this.from = this.to = this.shown = null;
    this.note = undefined;
  }
  sample(): boolean {
    return this.ready;
  }

  /** The share of the way from the last step to the newest one. */
  at(share: number): void {
    const { from, to } = this;
    if (!from || !to) return;
    const dents = blendDents(from.dents, to.dents, share);
    this.shown = {
      pieces: blend(from.pieces, to.pieces, share),
      robots: to.robots.map((robot, i) => blend(from.robots[i]!, robot, share)),
      ...(dents && { dents }),
    };
  }

  get ready(): boolean {
    return this.shown !== null;
  }
  get pieces(): Float32Array {
    return this.shown!.pieces;
  }
  get dents(): Float32Array | undefined {
    return this.shown?.dents;
  }
  robot(index: number): Float32Array {
    // Most of the time nobody drives along as a ghost.
    return this.shown?.robots[index] ?? NO_ROBOT;
  }
}
const NO_ROBOT = new Float32Array();

/**
 * The parts of the view that a film takes into its own hands are private there. The brackets let us in,
 * and the type check still tells us when one of them gets another name or shape.
 */
type Eye = ReturnType<View['seats']['of']>;
/** What an eye asks its cameraman in every picture. */
type FilmCamera = Pick<Eye['cameraman'], 'isAt' | 'isFree'> & { update(): CameraPose };

/** From this speed on a film shows time lapse. */
const LAPSE = 5;

/** Pictures until the strip that opens a replay covers the most: nine tenths. */
const COVERED = 13;

const [width, height] = [window.innerWidth, window.innerHeight];
const picture = document.createElement('canvas');
const screen = document.querySelector<HTMLCanvasElement>('#view')!;
Object.assign(screen, { width: width * devicePixelRatio, height: height * devicePixelRatio });
const root = document.querySelector<HTMLElement>('#ui')!;
const lens = new Lens(screen);

const settings: Settings = {
  ...DEFAULT_SETTINGS,
  pace: 'full',
  quality: 'high',
  keyBar: 'hidden',
  botSkill: 'champion',
  modeId: 'solo-match',
};
/** People have come to watch, as in the simulator: when two robots play against each other. */
let crowd = false;
const options = (): ViewOptions => {
  const { quality, pieceLook, camera } = settings;
  return { quality, pieceLook, camera, aimGuide: take?.ring ?? false, crowd };
};
/** What the screens hide of the picture. The simulator then moves its own camera aside. */
const actions = {
  coverReplay: (edges: Edges) => (room || referee) && view.coverMatch(edges),
  cover: (covered: Covered, guest: ShownRobot | null = null) => {
    if (!inShow() || !take.display) return;
    const team = guest?.isRival ? 'red' : 'blue';
    view.showIdle(guest?.robotId ?? robotNow(), { covered, team });
  },
  coverResult: (covered: Covered) => {
    letGo();
    view.goRound(lastTree.of(result!), covered);
  },
};
/** Nobody presses the other buttons: one action, or a group of them. */
const nothing = new Proxy(() => {}, { get: () => () => {} });
const ui = createGameUi(
  root,
  { modes: MODES, robots: ROBOTS, measured: MEASURED, version },
  new Proxy(actions, {
    get: (known, name) => Reflect.get(known, name) ?? nothing,
  }) as unknown as UiActions,
);
let take: Take;
const view = new View(picture, options());
const [seats, menu] = [view['seats'], view['menu']];
/** The cameraman that each eye had before a film brought its own. */
const cameramen = new Map<Eye, Eye['cameraman']>();
/** The eyes of those who play, and the one of a replay. */
function eyes(): readonly Eye[] {
  const all = [...seats.all, view['replay'].eye];
  for (const one of all) if (!cameramen.has(one)) cameramen.set(one, one.cameraman);
  return all;
}
const hand = menu['hand'];
const hold = (one: Eye, cameraman: FilmCamera | Eye['cameraman']): void =>
  void Object.assign(one, { cameraman });
/** Gives the picture back its own camera. */
const letGo = (): void => {
  Object.assign(menu, { hand });
  for (const [one, cameraman] of cameramen) hold(one, cameraman);
};
const filmKeys = new FilmKeys();
document.body.append(filmKeys.element);
const moments = new Moments();
Object.assign(view, { blender: moments });
const sheet = document.head.appendChild(document.createElement('style'));

let lastTree = new LastTree();

let takeName = '';
/** Looks for words and keys that the picture cuts off. */
let cutOff = watcher();
let play: Play;
/** How far the player is ahead of the best run of a drill. */
let race: Race | null = null;
/** Open while the film shows a replay. */
let room: ReplayRoom | null = null;
/** Judges the match while the film shows that. */
let referee: Referee | null = null;
/** Somebody who plays for the first time. */
let beginner: Beginner | null = null;
/** The page of the menu that the film shows. */
let page: Page | null = null;
let last: SessionUpdate;
/** The match is over and its result is on the screen. */
let result: MatchResult | null = null;
let shot = 0;
/** Length of the take in seconds. */
let long = 0;
/** Steps of the physics that the film has asked for, as a number with a fraction. */
let wanted = 0;
let done = 0;

/** Matches played ahead for a quick look without a plan. */
const rehearsals = new Map<Game, Rehearsal>();
async function rehearse(game: Game): Promise<Rehearsal> {
  const known = rehearsals.get(game) ?? (await Rehearsal.of(game));
  rehearsals.set(game, known);
  return known;
}

/** For a quick look one match for each plan of the lab is enough. */
async function rehearseLab(): Promise<PlanRun[]> {
  const runs: PlanRun[] = [];
  for (const plan of BUILDING_PLANS) runs.push(await playLab(plan, 1));
  return runs;
}

/** What the simulator would tell its sound, and since when the camera runs. */
let script = new Script(() => clock.now);
let began = 0;
/** One picture for the ears. Slow motion sounds lower, as in a replay. */
function listen(speed: number): void {
  const { scene, status } = last;
  if (speed < 1 && status.phase === 'running')
    // The replay knows only a few speeds, but the sound can do with any.
    script.show(scene, status, status.elapsed, speed as ReplaySpeed);
  else script.push(scene, status, clock.now);
}

let mark = NOWHERE;
const seen = (team: Team = 'blue'): Seen =>
  inShow() ? { ...NOWHERE, time: showTime } : seenIn(play, team);

/** Seconds in the show of the robot behind the menu, and which one it is. */
let showTime = 0;
let shown = '';
const inShow = (): boolean => 'show' in take.game || 'page' in take.game;
/** The robot behind the menu at this moment of the film. */
function robotNow(): string {
  if (page) return page.robot;
  return 'show' in take.game
    ? take.game.show.filter(([from]) => from <= shot / FPS).at(-1)![1]
    : '';
}

/** Seconds since the start of the match, negative while it is counted down. */
const matchTime = (): number =>
  last.status.phase === 'countdown' ? -last.status.countdown : play.look().time;

/**
 * Every key, every tree and every step of the path, with its second of the film: the words of a
 * tutorial follow them. And in every picture the place of the aim ring, from 0 to 1 across and down,
 * so that a cut can point at it.
 */
interface Note {
  readonly at: number;
  readonly what: string;
  readonly place?: readonly [number, number];
}
let notes: Note[] = [];
function noteRing(): void {
  const eye = seats.of();
  if (!eye.aim.group.visible) return;
  // At a container the robot hides the ring. But then the small picture is open and shows it.
  const isSmall = eye.inset.opened === 1;
  const { x, y } = eye.aim['ring'].position
    .clone()
    .project(isSmall ? eye.inset.camera : eye.camera);
  const whole = { left: 0, bottom: 0, width: eye.width, height: eye.height };
  const box = isSmall ? boxOf(eye.team, eye.width, eye.height, eye.edges) : whole;
  const place = [
    (box.left + (box.width * (1 + x)) / 2) / eye.width,
    1 - (box.bottom + (box.height * (1 + y)) / 2) / eye.height,
  ].map((share) => Number(share.toFixed(4))) as [number, number];
  notes.push({ at: shot / FPS, what: 'ring', place });
}

/** What happens before the film begins is nobody's news. */
function step(isSeen = true): void {
  done += 1;
  // After the match everything stands still.
  if (result) return;
  last = play.step();
  result = last.result;
  lastTree.watch(last.moments);
  const trees = last.moments.filter(({ rule, kind }) => rule === 'S-TREE' && kind === 'gain');
  for (const what of [...play.keys.pressed, ...trees.map(() => 'tree')])
    notes.push({ at: shot / FPS, what });
  if (!isSeen) return;
  if (take.keys) filmKeys.press(play.keys, clock.now);
  const { drill } = last.status;
  view.push(last.scene, last.status, clock.now);
  // At time lapse one signal would run into the next.
  if ((take.speed?.(shot / FPS, mark) ?? 1) < LAPSE) script.celebrate(last.moments);
  if (take.labels !== false) view.celebrate(last.moments);
  // The people in the hall cheer, whether the film shows the display or not.
  if (result && !take.display) actions.coverResult({ left: 0, bottom: 0 });
  if (!take.display) return;
  ui.updateMatch(last.status, false);
  beginner?.see(last.status, ui);
  if (drill && race) ui.showGap(race.update(drill, last.scene.robots[0]!));
  if (last.events.length > 0) ui.addEvents(last.events);
  if (last.moments.length > 0) ui.addMoments(last.moments);
  // The player of the films has no path, so no step can be done.
  const path = { results: [], runs: [], steps: [] };
  const about = {
    best: null,
    bestRun: null,
    step: null,
    tournament: null,
    before: path,
    now: path,
    saved: true,
    settings,
  };
  if (result) ui.showResult(result, about);
}

const unit = (v: Vec3): Vec3 => scale(v, 1 / length(v));

/** Even places on a round opening, in an order that has nothing to do with the time. */
const onLens = (exposure: number, n: number): readonly [number, number] => {
  const i = (exposure * (n % 5 === 0 ? 7 : 5)) % n;
  const [far, angle] = [Math.sqrt((i + 0.5) / n), i * 2.399963];
  return [far * Math.cos(angle), far * Math.sin(angle)];
};
/** Even places inside one pixel. */
const inPixel = (i: number): readonly [number, number] => [
  ((i * 0.754877666) % 1) - 0.5,
  ((i * 0.569840291) % 1) - 0.5,
];

/** The camera of the simulator for one exposure through one place on the lens. */
function poseOf(
  { eye, at, fov, focus = at, lens: radius = 0, lean = 0 }: Shot,
  { width, height }: Pick<Eye, 'width' | 'height'>,
  i: number,
  n: number,
) {
  const ahead = unit(sub(at, eye));
  const side = unit(cross(ahead, [0, 1, 0]));
  const above = cross(side, ahead);
  const [sin, cos] = [Math.sin((lean * Math.PI) / 180), Math.cos((lean * Math.PI) / 180)];
  const up = add(scale(above, cos), scale(side, sin));
  const right = add(scale(side, cos), scale(above, -sin));
  const [a, b] = onLens(i, n).map((v) => v * radius) as [number, number];
  const moved = (p: Vec3): [number, number, number] => [
    p[0] + right[0] * a + up[0] * b,
    p[1] + right[1] * a + up[1] * b,
    p[2] + right[2] * a + up[2] * b,
  ];
  const far = dot(sub(focus, eye), ahead);
  const angle = (fov * Math.PI) / 180;
  const half = far * Math.tan(angle / 2);
  const [px, py] = inPixel(i);
  // Moves the picture back, so that everything at the sharp distance stays where it is.
  const shift = [
    a / (half * (width / height)) + (2 * px) / (width * devicePixelRatio),
    b / half + (2 * py) / (height * devicePixelRatio),
  ] as const;
  return { position: moved(eye), target: moved(at), fov: angle, up, shift } satisfies CameraPose;
}

const film = {
  names: Object.keys(SCENES),
  width: screen.width,
  height: screen.height,
  /**
   * Plays up to the first picture of a scene. Without a plan it takes the match as it is, whether
   * it tells what the film wants to tell or not.
   */
  async begin(name: string, exposures: number, known: Planned | null, lab: readonly PlanRun[]) {
    const scene = SCENES[name];
    if (!scene) throw new Error(`No scene ${name}. There are: ${Object.keys(SCENES).join(', ')}`);
    take = { ...scene, ...(exposures && { exposures }) };
    [shot, takeName, cutOff] = [0, name, watcher()];
    sheet.textContent = take.css ?? '';
    root.style.visibility = take.display ? '' : 'hidden';
    filmKeys.element.hidden = !take.keys;
    letGo();
    room = referee = page = null;
    script = new Script(() => clock.now);
    if ('page' in take.game) page = pageOf(take.game.page, lab.length ? lab : await rehearseLab());
    if ('show' in take.game || 'page' in take.game) await this.beginShow();
    else await this.beginMatch(known ?? planned(await rehearse(take.game), take.game, take));
    notes = [];
    began = clock.now;
    // Many exposures make smoother edges than many pixels.
    const fine = (take.exposures ?? USUAL) >= 8 ? 1 : 1.5;
    view['renderer'].setPixelRatio(fine * devicePixelRatio);
    view['renderer'].setSize(width, height, false);
    return {
      pictures: Math.round(long * FPS),
      display: Boolean(take.display || take.keys),
      hasWords: Boolean(take.keys),
    };
  },
  notes: () => notes,

  async beginShow(): Promise<void> {
    long = take.seconds as number;
    showTime = typeof take.from === 'number' ? take.from : 0;
    view.showIdle((shown = robotNow()));
    view.resize(width, height, ui.rem());
    menu.run = () => showTime;
    if (!take.display) return;
    Object.assign(settings, { robotId: robotNow(), camera: 'driver', level: 'easy', pace: null });
    if (page) page.open(ui, settings);
    else ui.showHome({ ...settings, modeId: 'free-practice' }, NOBODY, {}, dayAfter(0));
    await layout();
  },

  async beginMatch({ game, start, ...known }: Planned): Promise<void> {
    const { display = false } = take;
    [mark, long] = [known.mark, known.seconds];
    // The last half second runs with pictures: labels, numbers and shadows find their places.
    const runIn = 0.5;
    // Takes of one match that follow each other are filmed in one go.
    const isSame = JSON.stringify(play?.game) === JSON.stringify(game);
    const isLater = isSame && !result && matchTime() < start - runIn;
    if (!isLater) {
      play?.stop();
      play = await Play.start(game);
      [wanted, done, result] = [0, 0, null];
      lastTree = new LastTree();
    }
    const foe = foeOf(game);
    const botSkill = foe?.skill ?? 'champion';
    const friend = { ...settings.friend, robotId: foe?.robot ?? game.robot };
    Object.assign(settings, { robotId: game.robot, botSkill, friend, camera: 'driver' });
    crowd = hasSpectators(play.mode);
    view.setOptions(options());
    view.load(play.setup, foe?.isFriend ? ['blue', 'red'] : ['blue']);
    view.resize(width, height, ui.rem());
    const first = isLater ? last : play.lookAt(0);
    view.push(first.scene, first.status, clock.now);
    moments.at(1);
    // Whoever still cheers for the take before calms down: once to the end of the joy, once to rest.
    for (let i = 0; i < 2; i++) view['venue'].update(5, null);
    // The people take their places while no time passes in the film.
    await clock.load(view.firstPicture());
    if (take.judge) return this.openJudge(take.judge, start);
    beginner = take.isFirst ? new Beginner(play.mode) : null;
    if (display) ui.showMatch(play.mode, settings, beginner?.step ?? null, false, roundOf(game));
    this.beginRace();
    do step(false);
    while (matchTime() < start - runIn);
    step();
    step();
    while (matchTime() < start) {
      const before = matchTime();
      step();
      step();
      // Whoever waits for a second after the last one waits forever.
      if (matchTime() === before) throw new Error(`The match ends before second ${start}`);
      listen(1);
      moments.at(1);
      this.expose(0, 0, 1);
      clock.pass(1000 / FPS);
    }
    wanted = done;
    if (display) await layout();
    if (take.replay) await this.openReplay(take.replay);
  },

  /** The match to judge, with the referee's screen, at the first picture of the film. */
  async openJudge(presses: Presses, start: number): Promise<void> {
    referee = new Referee(play, play.game.judged!, { ui, view, sound: script }, presses);
    referee.goTo(start, (ms) => (clock.pass(ms), clock.now));
    await layout();
  },

  /** The replay as the simulator opens it. Only the worker is missing: the answers come at once. */
  async openReplay(rule: RuleId): Promise<void> {
    const { clips, ...rest } = play.review();
    const clip = clips.find((one) => one.rule === rule && one.team === 'blue');
    if (!clip) throw new Error(`Nothing to watch again: ${rule}`);
    const answer = (message: ToWorker): void => {
      if (message.type === 'look') room!.receive({ type: 'scene', ...play.lookAt(message.time) });
    };
    const audience = {
      mode: play.mode,
      team: 'blue',
      mistakeOf: 'blue',
      cameraOf: () => 'driver' as const,
    } as const;
    room = new ReplayRoom(ui, () => view, answer, script);
    room.open({ type: 'review', clips, ...rest }, audience);
    // The camera has to know what the plates hide before it chooses its place.
    await layout();
    room.show(clip);
    room.draw(clock.now);
  },

  /** The best run of a drill drives along, as in the simulator. */
  beginRace(): void {
    const { best, game, mode } = play;
    const { value, steps, stars, track = null } = best ?? {};
    view.setGhost(track);
    race = null;
    if (!mode.drill || !value || !steps || !stars || !track) return;
    race = new Race({ value, steps, track }, mode.drill.ghost);
    const run: BestRun = {
      modeId: mode.id,
      robotId: game.robot,
      pace: game.pace ?? 'full',
      level: 'easy',
      value,
      better: mode.drill.measure.better,
      stars,
      mostStars: stars,
      steps,
      track,
      date: '',
      version,
      edition: EDITION,
    };
    if (take.display) ui.showBestRun(run);
  },

  /**
   * Takes the next picture. One that nobody keeps only moves everything on. One that is not even
   * drawn does that as well, but the camera goes the same way: so a long take can be filmed in parts.
   */
  next(isKept: boolean, isDrawn = true): void {
    const { speed = () => 1, shutter = 0.5, camera } = take;
    const exposures = isKept || !isDrawn ? (take.exposures ?? USUAL) : 1;
    const t = shot / FPS;
    const pace = speed(t, mark) / FPS;
    const start = clock.now;
    const from = showTime;
    if (inShow() && robotNow() !== shown) {
      letGo();
      view.showIdle((shown = robotNow()));
    }
    if (room && shot === Math.round(long * FPS) - COVERED) wipe(root.querySelector('.replay')!);
    page?.draw(ui, t);
    if (isKept && isDrawn) lens.open();
    for (let i = 0; i < exposures; i++) {
      const share = exposures === 1 ? 0 : (i / (exposures - 1)) * shutter;
      if (inShow()) showTime = from + share * pace;
      else if (room) room.draw(start + (share * 1000) / FPS);
      else if (referee) referee.draw(t + share / FPS, start + (share * 1000) / FPS);
      else this.playTo(wanted + share * pace * RATE);
      if (!isDrawn) {
        if (typeof camera === 'function')
          for (const { team } of seats.all) camera(t + share / FPS, seen(team), mark, team);
        continue;
      }
      this.expose(t + share / FPS, i, exposures, start + (share * 1000) / FPS);
      if (!isKept) continue;
      lens.expose(picture, 1 / exposures);
      lens.settle();
    }
    if (isKept && isDrawn) lens.close(0.22);
    if (isDrawn && take.ring) noteRing();
    showTime = from + pace;
    wanted += pace * RATE;
    if (!inShow() && !room && !referee) listen(pace * FPS);
    clock.pass(1000 / FPS);
    filmKeys.light(clock.now);
    // Ten times a second is often enough, and does not slow the work down.
    if (isDrawn && (take.display || take.keys) && shot % 6 === 0) {
      const fault = cutOff(t);
      if (fault) throw new Error(`${CUT_OFF}: ${takeName} at ${t.toFixed(1)} s, ${fault}`);
    }
    shot += 1;
  },

  playTo(due: number): void {
    while (done < due) step();
    moments.at(1 - (done - due));
  },

  expose(t: number, i: number, n: number, now = clock.now): void {
    const { camera, near = 0.05 } = take;
    for (const one of eyes()) one.camera.near = near;
    if (typeof camera === 'function') {
      for (const one of eyes()) {
        const pose = poseOf(camera(t, seen(one.team), mark, one.team), one, i, n);
        const own = { update: () => pose, isAt: () => false, isNear: false, isFree: false };
        hold(one, own);
        if (one === seats.of()) Object.assign(menu, { hand: own });
      }
    } else {
      letGo();
      const mode = camera.filter(([from]) => from <= t).at(-1)?.[1] ?? 'driver';
      if (mode !== settings.camera) {
        Object.assign(settings, { camera: mode });
        view.setOptions(options());
        if (take.display) ui.updateSettings(settings);
      }
    }
    view.render(now);
  },

  async send(): Promise<void> {
    const blob = await new Promise<Blob | null>((good) => screen.toBlob(good, 'image/jpeg', 1));
    const answer = await fetch('/picture', { method: 'POST', body: blob });
    if (!answer.ok) throw new Error(`The picture did not arrive: ${await answer.text()}`);
  },

  /** What the take sounds like, once it is filmed: samples of 16 bits, left and right in turn. */
  async sound(): Promise<string> {
    if (inShow()) return textOf(await murmur(long));
    const players: readonly Team[] = foeOf(play.game)?.isFriend ? ['blue', 'red'] : ['blue'];
    const load = (sound: SoundView): void => sound.load(play.setup, { players, crowd });
    return textOf(await record(script.lines, began, long, load));
  },

  /** For finding moments and places. */
  where: () => (inShow() ? { showTime } : { ...seen(), score: last?.status.scores.blue?.total }),
};
Object.assign(window, { film });
await clock.load(view.ready());
screen.classList.add('is-drawn');
document.title = 'ready';
