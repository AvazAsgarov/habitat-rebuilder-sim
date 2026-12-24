/**
 * The film stage: plays a real match, holds a camera of its own into it and takes one picture after
 * the other. It uses the picture and the display of the simulator as they are and changes nothing in
 * them: the camera and the positions are handed in from outside.
 */
import { clock, layout } from './clock';
import type { MatchResult, SessionUpdate } from '../../../src/modes/types';
import type { CameraMode, Settings } from '../../../src/progress/types';
import type { CameraPose } from '../../../src/render/cameras';
import type { Covered, ViewOptions } from '../../../src/render/types';
import { View } from '../../../src/render/view';
import { ROBOTS } from '../../../src/robots';
import { MEASURED } from '../../../src/robots/measured';
import { MODES } from '../../../src/modes';
import { add, dot, length, scale, sub, type Vec3 } from '../../../src/shared/math';
import type { SceneFrame } from '../../../src/sim/types';
import { createGameUi } from '../../../src/ui';
import type { UiActions } from '../../../src/ui/types';
import { LastTree } from '../../../src/app/last-tree';
import { version } from '../../../package.json';
import type { Shot } from './camera';
import { Rehearsal, seenIn, type Cue, type Seen } from './cues';
import { FilmKeys } from './keys';
import { Lens } from './lens';
import { Play, RATE, type Game } from './play';
import { SCENES } from './scenes';

const FPS = 60;
/** Exposures for one picture, if a take does not say otherwise. */
const USUAL = 16;
const STRIDE = 7;

export interface Take {
  /** A match, or the robots behind the menu, each until the second in which the next one comes. */
  readonly game: Game | { readonly show: readonly (readonly [from: number, robot: string])[] };
  /** The first picture: a time in seconds, negative before the start, or something that happens. */
  readonly from: number | Cue;
  /** Length on the screen, or for a film in real time what happens at its end. */
  readonly seconds: number | Cue;
  /**
   * Seconds of the match in one second of the film, at a moment of the film. `mark` is the moment
   * of the cue.
   */
  readonly speed?: (t: number, mark: Seen) => number;
  /**
   * `mark` is the moment of the cue; `seen` is the robot now. Or the cameras of the simulator, each
   * with the second in which the player changes to it. Without one it holds its own camera.
   */
  readonly camera:
    | ((t: number, seen: Seen, mark: Seen) => Shot)
    | readonly (readonly [from: number, mode: CameraMode])[];
  /** Shows the menu, the display of the match and the result, as the player sees them. */
  readonly display?: boolean;
  /** Shows which keys are pressed. */
  readonly keys?: boolean;
  /** Points and penalties at the place where they happen. */
  readonly labels?: boolean;
  /** The ring where the hand comes down. */
  readonly ring?: boolean;
  /** Nothing nearer than this is drawn, in metres. Inside a robot it has to be small. */
  readonly near?: number;
  /** How long the shutter is open, as a share of the time between two pictures. */
  readonly shutter?: number;
  readonly exposures?: number;
  /** Style rules for this film only, for example to hide the key help. */
  readonly css?: string;
}

/** Shows exactly the moment that the film wants, between two steps of the physics. */
class Moments {
  private from: readonly Float32Array[] = [];
  private to: readonly Float32Array[] = [];
  private shown: Float32Array[] = [];

  push(): void {}
  reset(): void {}
  sample(): boolean {
    return true;
  }
  set({ pieces, robots }: SceneFrame): void {
    this.shown = [pieces, ...robots];
  }
  get ready(): boolean {
    return this.shown.length > 0;
  }
  get pieces(): Float32Array {
    return this.shown[0]!;
  }
  robot(index: number): Float32Array {
    return this.shown[index + 1]!;
  }

  next({ pieces, robots }: SceneFrame): void {
    this.from = this.to;
    this.to = [pieces, ...robots].map((values) => values.slice());
    if (this.from.length !== this.to.length) this.from = this.to;
  }

  at(t: number): void {
    this.shown = this.to.map((to, k) => {
      const from = this.from[k]!;
      const out = to.slice();
      for (let o = 0; o < to.length; o += STRIDE) {
        let dot = 0;
        for (let i = o + 3; i < o + STRIDE; i++) dot += from[i]! * to[i]!;
        for (let i = o; i < o + STRIDE; i++) {
          const start = i > o + 2 && dot < 0 ? -from[i]! : from[i]!;
          out[i] = start + (to[i]! - start) * t;
        }
        const length = Math.hypot(out[o + 3]!, out[o + 4]!, out[o + 5]!, out[o + 6]!);
        for (let i = o + 3; i < o + STRIDE; i++) out[i]! /= length;
      }
      return out;
    });
  }
}

/** The parts of the view that a film takes into its own hands. */
interface Inside {
  blender: Moments;
  cameraman: { update(): CameraPose; readonly isFree: boolean };
  hand: { update(): CameraPose; readonly isNear: boolean };
  runShow: () => number;
  camera: { near: number };
  renderer: {
    setPixelRatio(ratio: number): void;
    setSize(w: number, h: number, css: boolean): void;
  };
}

const [width, height] = [window.innerWidth, window.innerHeight];
const picture = document.createElement('canvas');
const screen = document.querySelector<HTMLCanvasElement>('#view')!;
Object.assign(screen, { width: width * devicePixelRatio, height: height * devicePixelRatio });
const root = document.querySelector<HTMLElement>('#ui')!;
const lens = new Lens(screen);

const settings: Settings = {
  ...{
    level: 'easy',
    pace: 'full',
    treeValue: 140,
    breakdowns: false,
    quality: 'high',
    pieceLook: 'colour',
    camera: 'driver',
    keyBar: 'hidden',
  },
  ...{ robotId: ROBOTS[0]!.id, botSkill: 'champion', botRobot: 'same', modeId: 'solo-match' },
};
const options = (aimGuide: boolean): ViewOptions => ({ ...settings, aimGuide });
/** What the screens hide of the picture. The simulator then moves its own camera aside. */
const actions = {
  cover: (covered: Covered) => inShow() && take.display && view.showIdle(robotNow(), { covered }),
  coverResult: (covered: Covered) => {
    letGo();
    view.goRound(lastTree.in(result!), covered);
  },
};
const ui = createGameUi(
  root,
  { modes: MODES, robots: ROBOTS, measured: MEASURED, version },
  // Nobody presses the other buttons.
  new Proxy(actions, {
    get: (known, name) => Reflect.get(known, name) ?? (() => {}),
  }) as unknown as UiActions,
);
const view = new View(picture, options(false));
const inside = view as unknown as Inside;
const { hand, cameraman } = inside;
/** Gives the picture back its own camera. */
const letGo = (): unknown => Object.assign(inside, { cameraman, hand });
const filmKeys = new FilmKeys();
document.body.append(filmKeys.element);
const moments = new Moments();
inside.blender = moments;
const sheet = document.head.appendChild(document.createElement('style'));

const lastTree = new LastTree();

let take: Take;
let play: Play;
let last: SessionUpdate;
/** The match is over and its result is on the screen. */
let result: MatchResult | null = null;
let shot = 0;
/** Length of the take in seconds. */
let long = 0;
/** Steps of the physics that the film has asked for, as a number with a fraction. */
let wanted = 0;
let done = 0;

/** Matches played ahead, by their games. */
const rehearsals = new Map<string, Rehearsal>();
async function rehearse(game: Game): Promise<Rehearsal> {
  const name = JSON.stringify(game);
  const known = rehearsals.get(name) ?? (await Rehearsal.of(game));
  rehearsals.set(name, known);
  return known;
}

const SEEDS = 30;
const chosen = new Map<Game, Game>();
/** The same game with a seed that brings what the film wants to tell. */
async function choose(game: Game): Promise<Game> {
  const known = chosen.get(game) ?? (game.seek ? await search(game) : game);
  chosen.set(game, known);
  return known;
}
async function search(game: Game): Promise<Game> {
  for (let seed = game.seed; seed < game.seed + SEEDS; seed++) {
    const played = { ...game, seed };
    if ((await rehearse(played)).brings(game.seek)) return played;
  }
  throw new Error('No match ends as the film wants it');
}

const NOWHERE: Seen = { time: 0, robot: [0, 0, 0], heading: 0, tool: [0, 0, 0] };
let mark = NOWHERE;
const seen = (): Seen => (inShow() ? { ...NOWHERE, time: showTime } : seenIn(play));

/** Seconds in the show of the robot behind the menu, and which one it is. */
let showTime = 0;
let shown = '';
const inShow = (): boolean => 'show' in take.game;
/** The robot behind the menu at this moment of the film. */
const robotNow = (): string =>
  'show' in take.game ? take.game.show.filter(([from]) => from <= shot / FPS).at(-1)![1] : '';

/** Seconds since the start of the match, negative while it is counted down. */
const matchTime = (): number =>
  last.status.phase === 'countdown' ? -last.status.countdown : play.look().time;

/** Every key and every tree, with its second of the film: the words of a tutorial follow them. */
let notes: { readonly at: number; readonly what: string }[] = [];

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
  moments.next(last.scene);
  if (take.labels !== false) view.celebrate(last.moments);
  if (!take.display) return;
  ui.updateMatch(last.status, false);
  if (last.events.length > 0) ui.addEvents(last.events);
  if (last.moments.length > 0) ui.addMoments(last.moments);
  // The player of the films has no path, so no step can be done.
  const path = { results: [], runs: [], steps: [] };
  const about = { best: null, bestRun: null, before: path, now: path, saved: true, settings };
  if (result) ui.showResult(result, about);
}

const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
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
    a / (half * (width / height)) + (2 * px) / screen.width,
    b / half + (2 * py) / screen.height,
  ] as const;
  return { position: moved(eye), target: moved(at), fov: angle, up, shift } satisfies CameraPose;
}

const film = {
  names: Object.keys(SCENES),
  width: screen.width,
  height: screen.height,
  /** Plays up to the first picture of a scene. A quick look takes the first match, won or not. */
  async begin(name: string, exposures: number, isQuick: boolean) {
    const scene = SCENES[name];
    if (!scene) throw new Error(`No scene ${name}. There are: ${Object.keys(SCENES).join(', ')}`);
    take = { ...scene, ...(exposures && { exposures }) };
    shot = 0;
    sheet.textContent = take.css ?? '';
    root.style.visibility = take.display ? '' : 'hidden';
    filmKeys.element.hidden = !take.keys;
    letGo();
    if ('show' in take.game) await this.beginShow();
    else await this.beginMatch(isQuick ? take.game : await choose(take.game));
    notes = [];
    // Many exposures make smoother edges than many pixels.
    const fine = (take.exposures ?? USUAL) >= 8 ? 1 : 1.5;
    inside.renderer.setPixelRatio(fine * devicePixelRatio);
    inside.renderer.setSize(width, height, false);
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
    view.resize(width, height);
    inside.runShow = () => showTime;
    if (!take.display) return;
    Object.assign(settings, { robotId: robotNow(), camera: 'driver', level: 'easy', pace: null });
    ui.showHome({ ...settings, modeId: 'free-practice' }, { results: [], runs: [], steps: [] });
    await layout();
  },

  async beginMatch(game: Game): Promise<void> {
    const { from, seconds, display = false, ring = false } = take;
    if (typeof from === 'number') mark = { ...NOWHERE, time: from };
    else mark = (await rehearse(game)).find(from);
    const start = mark.time + (typeof from === 'number' ? 0 : (from.plus ?? 0));
    if (typeof seconds === 'number') long = seconds;
    else long = (await rehearse(game)).find(seconds).time + (seconds.plus ?? 0) - start;
    // The last half second runs with pictures: labels, numbers and shadows find their places.
    const runIn = 0.5;
    // Takes of one match that follow each other are filmed in one go.
    const isLater = play?.game === game && !result && matchTime() < start - runIn;
    if (!isLater) {
      play?.stop();
      play = await Play.start(game);
      [wanted, done, result] = [0, 0, null];
      lastTree.start('blue');
    }
    const botSkill = game.foe?.skill ?? 'champion';
    Object.assign(settings, { robotId: game.robot, botSkill, camera: 'driver' });
    view.setOptions(options(ring));
    view.load(play.setup, 'blue');
    view.resize(width, height);
    if (display) ui.showMatch(play.mode, settings);
    do step(false);
    while (matchTime() < start - runIn);
    step();
    step();
    while (matchTime() < start) {
      step();
      step();
      moments.at(1);
      this.expose(0, 0, 1);
      clock.pass(1000 / FPS);
    }
    wanted = done;
    if (display) await layout();
  },

  /** Takes the next picture. One that nobody keeps only moves everything on. */
  next(isKept: boolean): void {
    const { speed = () => 1, shutter = 0.5 } = take;
    const exposures = isKept ? (take.exposures ?? USUAL) : 1;
    const t = shot / FPS;
    const pace = speed(t, mark) / FPS;
    const start = clock.now;
    const began = showTime;
    if (inShow() && robotNow() !== shown) {
      letGo();
      view.showIdle((shown = robotNow()));
    }
    if (isKept) lens.open();
    for (let i = 0; i < exposures; i++) {
      const share = exposures === 1 ? 0 : (i / (exposures - 1)) * shutter;
      if (inShow()) showTime = began + share * pace;
      else this.playTo(wanted + share * pace * RATE);
      this.expose(t + share / FPS, i, exposures, start + (share * 1000) / FPS);
      if (!isKept) continue;
      lens.expose(picture, 1 / exposures);
      lens.settle();
    }
    if (isKept) lens.close(0.22);
    showTime = began + pace;
    wanted += pace * RATE;
    clock.pass(1000 / FPS);
    filmKeys.light(clock.now);
    shot += 1;
  },

  playTo(due: number): void {
    while (done < due) step();
    moments.at(1 - (done - due));
  },

  expose(t: number, i: number, n: number, now = clock.now): void {
    const { camera, near = 0.05 } = take;
    inside.camera.near = near;
    if (typeof camera === 'function') {
      const pose = poseOf(camera(t, seen(), mark), i, n);
      const own = { update: () => pose, isNear: false, isFree: false };
      Object.assign(inside, { cameraman: own, hand: own });
    } else {
      letGo();
      const mode = camera.filter(([from]) => from <= t).at(-1)?.[1] ?? 'driver';
      if (mode !== settings.camera) {
        Object.assign(settings, { camera: mode });
        view.setOptions(options(take.ring ?? false));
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

  /** For finding moments and places. */
  where: () => (inShow() ? { showTime } : { ...seen(), score: last?.status.scores.blue?.total }),
};
export type Film = typeof film;
Object.assign(window, { film });
document.title = 'ready';
