/**
 * The film stage: plays a real match, holds a camera of its own into it and takes one picture after
 * the other. It uses the picture and the display of the simulator as they are and changes nothing in
 * them: the camera and the positions are handed in from outside.
 */
import { clock } from './clock';
import type { SessionUpdate } from '../../../src/modes/types';
import type { Settings } from '../../../src/progress/types';
import type { CameraPose } from '../../../src/render/cameras';
import type { ViewOptions } from '../../../src/render/types';
import { View } from '../../../src/render/view';
import { ROBOTS } from '../../../src/robots';
import { MEASURED } from '../../../src/robots/measured';
import { MODES } from '../../../src/modes';
import { add, dot, headingOf, length, scale, sub, type Vec3 } from '../../../src/shared/math';
import type { SceneFrame } from '../../../src/sim/types';
import { createGameUi } from '../../../src/ui';
import type { UiActions } from '../../../src/ui/types';
import { version } from '../../../package.json';
import type { Shot } from './camera';
import { Lens } from './lens';
import { Play, RATE, type Game } from './play';
import { SCENES } from './scenes';

const FPS = 60;
const STRIDE = 7;

/** What a camera can follow. */
export interface Seen {
  readonly robot: Vec3;
  readonly heading: number;
  /** Where the hand grips. */
  readonly tool: Vec3;
}

export interface Take {
  readonly game: Game;
  /** Match time of the first picture. */
  readonly from: number;
  /** Length on the screen. */
  readonly seconds: number;
  /** Seconds of the match in one second of the film, at a moment of the film. */
  readonly speed?: (t: number) => number;
  readonly camera: (t: number, seen: Seen) => Shot;
  /** Shows the display of the match, as the player sees it. */
  readonly display?: boolean;
  /** The ring where the hand comes down. */
  readonly ring?: boolean;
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
  rig: { update(): CameraPose };
  rigMode: string;
  glide: null;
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
  ...{ level: 'easy', treeValue: 140, quality: 'high', pieceLook: 'colour', camera: 'driver' },
  ...{ robotId: ROBOTS[0]!.id, botSkill: 'champion', botRobot: 'same', modeId: 'solo-match' },
};
const options = (aimGuide: boolean): ViewOptions => ({ ...settings, aimGuide });
const nobody = new Proxy({}, { get: () => () => {} }) as UiActions;
const ui = createGameUi(
  root,
  { modes: MODES, robots: ROBOTS, measured: MEASURED, version },
  nobody,
);
const view = new View(picture, options(false));
const inside = view as unknown as Inside;
const moments = new Moments();
inside.blender = moments;
const sheet = document.head.appendChild(document.createElement('style'));

let take: Take;
let play: Play;
let last: SessionUpdate;
let shot = 0;
/** Steps of the physics that the film has asked for, as a number with a fraction. */
let wanted = 0;
let done = 0;

const seen = (): Seen => {
  const robot = play.look().robots.find(({ team }) => team === 'blue')!;
  return { robot: robot.position, heading: headingOf(robot.rotation), tool: robot.toolPoint };
};

function step(): void {
  last = play.step();
  done += 1;
  moments.next(last.scene);
  view.celebrate(last.moments);
  if (!take.display) return;
  ui.updateMatch(last.status, view.stats());
  if (last.events.length > 0) ui.addEvents(last.events);
  if (last.moments.length > 0) ui.addMoments(last.moments);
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
  width: screen.width,
  height: screen.height,
  /** Plays up to the first picture of a scene. */
  async begin(name: string, exposures?: number) {
    const scene = SCENES[name];
    if (!scene) throw new Error(`No scene ${name}. There are: ${Object.keys(SCENES).join(', ')}`);
    take = { ...scene, ...(exposures && { exposures }) };
    play?.stop();
    play = await Play.start(take.game);
    [shot, wanted, done] = [0, 0, 0];
    sheet.textContent = take.css ?? '';
    root.style.visibility = take.display ? '' : 'hidden';
    Object.assign(settings, { robotId: take.game.robot });
    view.setOptions(options(take.ring ?? false));
    view.load(play.setup, 'blue');
    view.resize(width, height);
    // Many exposures make smoother edges than many pixels.
    const fine = (take.exposures ?? 12) >= 8 ? 1 : 1.5;
    inside.renderer.setPixelRatio(fine * devicePixelRatio);
    inside.renderer.setSize(width, height, false);
    if (take.display) ui.showMatch(play.mode, settings);
    const runIn = 0.5;
    do step();
    while (last.status.phase === 'countdown' || play.look().time < take.from - runIn);
    // The last half second runs with pictures: labels, numbers and shadows find their places.
    moments.at(1);
    while (play.look().time < take.from) {
      step();
      step();
      moments.at(1);
      clock.pass(1000 / FPS);
      this.expose(take.camera(0, seen()), 0, 1);
    }
    wanted = done;
    return { pictures: Math.round(take.seconds * FPS), display: take.display ?? false };
  },

  /** Takes the next picture. */
  next(): void {
    const { camera, speed = () => 1, shutter = 0.5, exposures = 12 } = take;
    const t = shot / FPS;
    const rate = (speed(t) * RATE) / FPS;
    lens.open();
    const start = clock.now;
    for (let i = 0; i < exposures; i++) {
      const share = exposures === 1 ? 0 : (i / (exposures - 1)) * shutter;
      const due = wanted + share * rate;
      while (done < due) step();
      moments.at(1 - (done - due));
      this.expose(camera(t + share / FPS, seen()), i, exposures, start + (share * 1000) / FPS);
      lens.expose(picture, 1 / exposures);
      lens.settle();
    }
    lens.close(0.22);
    wanted += rate;
    clock.pass(1000 / FPS);
    shot += 1;
  },

  expose(from: Shot, i: number, n: number, now = clock.now): void {
    const pose = poseOf(from, i, n);
    Object.assign(inside, { rig: { update: () => pose }, rigMode: settings.camera, glide: null });
    view.render(now);
  },

  async send(): Promise<void> {
    const blob = await new Promise<Blob | null>((good) => screen.toBlob(good, 'image/jpeg', 1));
    const answer = await fetch('/picture', { method: 'POST', body: blob });
    if (!answer.ok) throw new Error(`The picture did not arrive: ${await answer.text()}`);
  },

  /** For finding moments and places. */
  where: () => ({ time: play.look().time, ...seen(), score: last.status.scores.blue?.total }),
};
export type Film = typeof film;
Object.assign(window, { film });
document.title = 'ready';
