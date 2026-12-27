import {
  InstancedMesh,
  Matrix4,
  Mesh,
  Texture,
  Vector3,
  WebGLRenderTarget,
  type Camera,
  type EventDispatcher,
  type Material,
  type Scene,
} from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Clip } from '../modes/clips';
import type { DrillStatus, Mark } from '../modes/drill';
import type { Rescues } from '../modes/rescues';
import type { Moment, SessionStatus } from '../modes/types';
import type { CameraMode } from '../progress/types';
import { packTrack } from '../replay/track';
import { getRobot, ROBOTS } from '../robots/index';
import { posePositions } from '../robots/placing';
import { createRandom } from '../shared/random';
import type { Breakable, SceneFrame, WorldSetup } from '../sim/types';
import { CONTAINER_SPOTS, START_POSES } from '../spec/field';
import { moment, type Recorder } from './effects/testing';
import type { Eye } from './eye';
import { standAt } from './testing/hiding';
import { piecesFrame, placeRobot } from './stage';
import { ORDER } from './spot/light';
import { View } from './view';
import { strokesFor } from './world/venue/board';
import { PARTS } from './world/venue/parts';

/** What the view asks the graphics card to do. */
const asked = vi.hoisted(() => ({
  pictures: 0,
  /** Left edge and width of the last pictures, and which camera took them. */
  halves: [] as { readonly at: readonly number[]; readonly camera: unknown }[],
  at: [] as readonly number[],
  /** Only a part of the picture is drawn on. */
  isPart: false,
  /** What was in the last picture of the outlines. */
  outlined: [] as Mesh[],
  /** The card has done all that it was asked for. */
  isFinished: true,
  /** Shapes, copies and materials that were drawn and not thrown away. */
  held: new Set<object>(),
}));

/** The card keeps what it draws until it is told that nobody needs it any more. */
const hold = (thing: EventDispatcher<{ dispose: object }>): void => {
  if (asked.held.has(thing)) return;
  asked.held.add(thing);
  const letGo = (): void => {
    asked.held.delete(thing);
    thing.removeEventListener('dispose', letGo);
  };
  thing.addEventListener('dispose', letGo);
};

// Everything but the graphics card is real.
vi.mock('three', async (original) => ({
  ...(await original<typeof import('three')>()),
  WebGLRenderer: class {
    getContext = (): object => ({
      ...{ UNSIGNALED: 0, SIGNALED: 1, flush() {}, deleteSync() {}, fenceSync: () => ({}) },
      getSyncParameter: () => Number(asked.isFinished),
    });
    shadowMap = {};
    info = { render: { calls: 0, triangles: 0 }, reset(): void {} };
    getClearColor(): void {}
    getClearAlpha = (): number => 1;
    setClearColor(): void {}
    setRenderTarget(): void {}
    setPixelRatio(): void {}
    setSize(): void {}
    compile(): void {}
    compileAsync = async (): Promise<void> => {};
    clear(): void {
      if (!asked.isPart) asked.halves = [];
    }
    clearColor(): void {}
    setViewport(left: number, _bottom: number, width: number): void {
      asked.at = [left, width];
    }
    setScissor(): void {}
    setScissorTest(isPart: boolean): void {
      asked.isPart = isPart;
    }
    render(scene: Scene, camera: Camera): void {
      asked.pictures++;
      scene.traverseVisible((thing) => {
        if (!(thing instanceof Mesh)) return;
        for (const part of [thing.geometry, thing.material].flat()) hold(part);
        if (thing instanceof InstancedMesh) hold(thing);
      });
      if (scene.overrideMaterial) {
        asked.outlined = [];
        scene.traverseVisible((thing) => {
          const isDrawn = thing instanceof Mesh && thing.layers.test(camera.layers);
          if (isDrawn) asked.outlined.push(thing);
        });
      }
      asked.halves = [...asked.halves.slice(-3), { at: asked.at, camera }];
    }
    dispose(): void {}
  },
  PMREMGenerator: class {
    fromScene = (): WebGLRenderTarget => new WebGLRenderTarget(1, 1);
    dispose(): void {}
  },
}));
vi.mock('./shade/baker', () => ({
  Baker: class {
    add = (): Texture => new Texture();
    draw(): void {}
    setAnisotropy(): void {}
    dispose(): void {}
  },
}));
vi.mock('./effects/labels', async () => {
  const testing = await import('./effects/testing');
  return { Labels: testing.Recorder };
});

vi.mock('./marks/stencil', () => ({
  Stencil: class {
    texture = new Texture();
    width = (): number => 3;
    cut = (): number[] => [0, 0, 1, 1];
  },
}));

const robots = [ROBOTS[0]!.id, ROBOTS[0]!.id] as const;
const setup: WorldSetup = {
  pieces: [{ kind: 'cone', position: [0, 0.06, 0.8], rotation: [0, 0, 0, 1] }],
  robots: robots.map((robotId, i) => {
    const team = i === 0 ? 'blue' : 'red';
    return { robotId, team, pose: START_POSES[team] };
  }),
};
const scene: SceneFrame = {
  pieces: piecesFrame(setup.pieces),
  robots: setup.robots.map(({ robotId, pose }) => {
    const robot = getRobot(robotId);
    return placeRobot(robot, pose, posePositions(robot, 'carry'));
  }),
};

const matrix = new Matrix4();
let view: View;
let now = 0;
/** The one eye that saw the last picture, of a match for one, of the menu or of a replay. */
const eyeOnScreen = (): Eye => {
  const eyes = [view['replay'].eye, ...view['seats'].all];
  const last = [...asked.halves]
    .reverse()
    .find(({ camera }) => eyes.some((eye) => eye.camera === camera));
  return eyes.find(({ camera }) => camera === last!.camera)!;
};
/** What writes the signs on that picture. */
const painter = (): Recorder => eyeOnScreen().effects['painter'] as Recorder;
const isAiming = (): boolean => eyeOnScreen().aim.group.visible;
const texts = (): string[] => painter().drawn.map(({ text }) => text);
/** Draws pictures for so many seconds. */
const run = (seconds: number): string[] => {
  for (let t = 0; t < seconds; t += 1 / 60) view.render((now += 1000 / 60));
  return texts();
};
const start = (): void => {
  view.load(setup, ['blue']);
  const status = { elapsed: 0, remaining: null, scores: {} };
  view.push(scene, status as unknown as SessionStatus, now);
};
/** Metres from the camera to the box round a drawn part, 0 inside of it. */
const gapTo = ({ geometry, matrix }: Mesh): number =>
  geometry.boundingBox!.distanceToPoint(
    eyeOnScreen().camera.position.clone().applyMatrix4(new Matrix4().copy(matrix).invert()),
  );
/** Metres to the farthest corner of the plane where the picture begins. What is nearer is cut open. */
const cutAt = (): number => {
  const { camera } = eyeOnScreen();
  camera.updateMatrixWorld();
  const corners = [-1, 1].flatMap((x) => [-1, 1].map((y) => new Vector3(x, y, -1)));
  return Math.max(...corners.map((at) => at.unproject(camera).distanceTo(camera.position)));
};
const news: Moment[] = [moment({ points: 30, rule: 'S-BLOCK2', at: [-0.7, 0.04, -1.69] })];

beforeEach(() => {
  view?.dispose();
  asked.isFinished = true;
  const canvas = { addEventListener() {}, removeEventListener() {} };
  view = new View(canvas as unknown as HTMLCanvasElement, {
    quality: 'fast',
    pieceLook: 'colour',
    camera: 'top',
    aimGuide: true,
  });
  view.resize(1280, 720, 16);
  start();
  run(0.1);
});

describe('the view', () => {
  it('shows the moments of a match and marks the opponent', () => {
    expect(texts()).toEqual([]);
    expect(painter().marks).toHaveLength(1);
    view.celebrate(news);
    expect(run(0.2)).toEqual(['+30']);
    expect(run(1)).toEqual([]);
  });

  it('starts the next match without what the last one left behind', () => {
    view.celebrate(news);
    run(0.2);
    start();
    expect(run(0.05)).toEqual([]);
  });

  it('does not get coarser because the page leaves pictures out', () => {
    view.setOptions({ quality: 'auto', pieceLook: 'colour', camera: 'top', aimGuide: true });
    for (let i = 0; i < 600; i++) {
      now += 1000 / 60;
      if (i % 2) view.render(now);
      else view.leaveOut(now);
    }
    expect(view.stats().quality).toBe('balanced');
    // The same number of pictures without a word from the page: the view is slow.
    for (let i = 0; i < 300; i++) view.render((now += 1000 / 30));
    expect(view.stats().quality).toBe('fast');
  });

  it('gives the first picture out when the graphics card has finished it', async () => {
    const before = asked.pictures;
    let isThere = false;
    asked.isFinished = false;
    const wait = (): Promise<void> => new Promise((go) => setTimeout(go, 60));
    const first = view.firstPicture().then(() => (isThere = true));
    await wait();
    expect(asked.pictures).toBeGreaterThan(before);
    expect(isThere).toBe(false);
    asked.isFinished = true;
    await first;
  });

  it('waits for nothing when the same robots start again', async () => {
    asked.isFinished = false;
    const isThere = async (): Promise<boolean> => {
      let isDone = false;
      const first = view.firstPicture().then(() => (isDone = true));
      await new Promise((go) => setTimeout(go));
      const answer = isDone;
      asked.isFinished = true;
      await first;
      asked.isFinished = false;
      return answer;
    };
    start();
    expect(await isThere()).toBe(true);
    const alone: WorldSetup = { ...setup, robots: [setup.robots[0]!] };
    view.load(alone, ['blue']);
    expect(await isThere(), 'another line-up').toBe(false);
    view.showIdle(robots[0]);
    view.load(alone, ['blue']);
    expect(await isThere(), 'from the menu').toBe(false);
  });

  it('keeps the last picture until a new match has its first positions', () => {
    view.load(setup, ['blue']);
    const before = asked.pictures;
    run(0.1);
    expect(asked.pictures).toBe(before);
    view.push(scene, { elapsed: 0 } as SessionStatus, now);
    run(0.1);
    expect(asked.pictures).toBeGreaterThan(before);
  });

  it('holds the moments during a pause, but goes on drawing', () => {
    view.celebrate(news);
    run(0.2);
    view.pause(true);
    const before = asked.pictures;
    expect(run(3)).toEqual(['+30']);
    expect(asked.pictures).toBeGreaterThan(before + 150);
    view.pause(false);
    expect(run(1)).toEqual([]);
  });

  it('shows on each robot what is broken, until it is repaired', () => {
    const shown = (): string[][] =>
      view['match']!.robots.map(({ fittings }) =>
        fittings
          .filter(({ mesh, fitting }) => mesh.visible && fitting.isBroken)
          .map(({ fitting }) => fitting.breaks!),
      );
    const whole = (): number =>
      view['match']!.robots[0]!.fittings.filter(({ mesh }) => mesh.visible).length;
    const push = (broken: readonly Breakable[]): void => {
      const damage = { red: { hardHits: 1, hitAgo: 0, broken, worn: broken } };
      view.push(scene, { elapsed: 0, damage } as unknown as SessionStatus, now);
      run(0.1);
    };
    expect(shown()).toEqual([[], []]);
    push(['left-front-chain', 'hand']);
    expect(shown()).toEqual([[], ['left-front-chain', 'hand']]);
    // Each fitting is there once, whole or broken.
    expect(whole()).toBe(5);
    push([]);
    expect(shown()).toEqual([[], []]);
  });

  it('drops old news when nobody was looking for a while', () => {
    view.celebrate(news);
    now += 60_000;
    expect(run(0.01)).toEqual([]);
  });

  it('marks nobody any more when the match is over, until the next one', () => {
    view.goRound(null, { left: 0.4, bottom: 0 });
    run(0.2);
    expect(painter().marks).toHaveLength(0);
    start();
    run(0.2);
    expect(painter().marks).toHaveLength(1);
  });

  it('shows the ghost at the same moment of the race as the robot', () => {
    const robot = getRobot(robots[0]);
    const lane = scene.robots[0]!;
    /** Drives along x and stops for a moment now and then. */
    const poseAt = (t: number): Float32Array =>
      lane.map((value, i) => (i % 7 === 0 ? value + 0.4 * t + 0.05 * Math.sin(5 * t) : value));
    view.load({ ...setup, robots: [setup.robots[0]!] }, ['blue']);
    view.setGhost(packTrack(robot.id, 'blue', { seconds: 9, poseAt }));
    const { bodies } = view['match']!.robots[0]!;
    const parts = view['drill']['ghost']['robot'].children;
    const place = new Vector3();
    let apart = 0;
    let pictures = 0;
    for (let i = 0; i < 200; i++) {
      now += 1000 / 60;
      // The physics answers a little later or earlier each time.
      const value = i / 60 + 0.004 * (i % 3);
      const status = { elapsed: value, drill: { value, marks: [] as readonly Mark[] } };
      view.push({ pieces: scene.pieces, robots: [poseAt(value)] }, status as SessionStatus, now);
      view.render(now + (i % 5));
      if (!view['drill']['ghost']['robot'].visible) continue;
      pictures++;
      const ways = bodies.map(({ matrix }, k) =>
        place.setFromMatrixPosition(matrix).distanceTo(parts[2 * k]!.position),
      );
      apart = Math.max(apart, ...ways);
    }
    expect(pictures).toBeGreaterThan(190);
    expect(parts[0]!.position.x - lane[0]!).toBeGreaterThan(1);
    // The track itself rounds and blends by less than this.
    expect(apart).toBeLessThan(0.002);
  });

  describe('while a robot is rescued', () => {
    const shown = (): Mesh[] =>
      (['blue', 'red'] as const).flatMap((team) =>
        view['hands'].of(team).filter(({ visible }) => visible),
      );
    const rescue = (rescues?: Rescues): void => {
      const status = { elapsed: now / 1000, ...(rescues && { rescues }) } as SessionStatus;
      view.push(scene, status, now);
      run(0.1);
    };
    const place = (mesh: Mesh): Vector3 => new Vector3().setFromMatrixPosition(mesh.matrix);
    const opacity = (mesh: Mesh): number => (mesh.material as Material).opacity;

    it('two hands hold it at both sides, and none are there before and after', () => {
      rescue();
      expect(shown()).toHaveLength(0);
      rescue({ red: { since: 1 } });
      const hands = shown();
      expect(hands).toEqual(view['hands'].of('red'));
      const [one, other] = hands.map(place) as [Vector3, Vector3];
      const width = 0.3;
      expect(one.distanceTo(other)).toBeGreaterThan(width);
      expect(one.distanceTo(other)).toBeLessThan(width + 0.1);
      const { position } = view['match']!.robots[1]!.frameIn(scene.robots[1]!);
      expect(one.add(other).multiplyScalar(0.5).x).toBeCloseTo(position[0], 5);
      rescue();
      expect(shown()).toHaveLength(0);
    });

    it('they come and go calmly, although nothing else moves', () => {
      const hands = [0.05, 0.15, 0.25, 0.35].map((since) => {
        rescue({ blue: { since } });
        return { there: opacity(shown()[0]!), height: place(shown()[0]!).y };
      });
      const there = hands.map((one) => one.there);
      expect(there).toEqual([...there].sort((a, b) => a - b));
      expect(there[0]).toBeLessThan(0.2);
      expect(there[3]).toBeCloseTo(1, 5);
      // From above they come, and up there they go again.
      const heights = hands.map((one) => one.height);
      expect(heights).toEqual([...heights].sort((a, b) => b - a));
      rescue({ blue: { since: 5.2, over: 0.2 } });
      expect(opacity(shown()[0]!)).toBeLessThan(0.5);
      expect(place(shown()[0]!).y).toBeGreaterThan(heights[3]! + 0.1);
    });

    it('their sleeves fade out, because nobody is drawn behind them', () => {
      const [hand] = view['hands'].of('blue');
      const { position, color } = hand!.geometry.attributes;
      const heights = Array.from({ length: position!.count }, (_, i) => position!.getY(i));
      const [low, high] = [Math.min(...heights), Math.max(...heights)];
      const left = (from: number, to: number): number[] =>
        heights.flatMap((y, i) => {
          const share = (y - low) / (high - low);
          return share >= from && share <= to ? [color!.getW(i)] : [];
        });
      expect(Math.min(...left(0, 0.5))).toBe(1);
      expect(Math.max(...left(0.97, 1))).toBeLessThan(0.05);
      // What shines through a sleeve has to be drawn before it, also the floor and the hall.
      const others: number[] = [];
      view['arena'].scene.traverse((one) => {
        const isHand = one.parent === view['hands'].group;
        if (one instanceof Mesh && !isHand && !one.material.transparent)
          others.push(one.renderOrder);
      });
      const solid = others.filter((order) => order < ORDER.veil);
      expect(solid.length).toBeGreaterThan(10);
      expect(hand!.renderOrder).toBeGreaterThan(Math.max(...solid));
    });

    it('the menu shows none of them', () => {
      rescue({ blue: { since: 1 } });
      view.showIdle(robots[0]);
      run(0.1);
      expect(shown()).toHaveLength(0);
    });
  });

  it('takes the marks and the ghost of a drill away with the next match', () => {
    const goal: Mark = { kind: 'goal', area: { minX: -1, maxX: -0.9, minZ: -1, maxZ: -0.9 } };
    const drill = { value: 1, marks: [goal] } as unknown as DrillStatus;
    const shown = (): number => view['drill']['marks']['goals'].geometry.drawRange.count;
    view.push(scene, { elapsed: 0.1, drill } as SessionStatus, now);
    run(0.5);
    expect(shown()).toBeGreaterThan(0);
    start();
    run(0.1);
    expect(shown()).toBe(0);
    expect(view['drill']['ghost'].poseAt(1)).toBeNull();
  });

  it.each([
    [1366, 641],
    [640, 360],
  ])('never cuts a robot in the menu open, however a hand holds it (%i x %i)', (width, height) => {
    view.resize(width, height, 16);
    for (const { id } of ROBOTS) {
      view.showIdle(id);
      run(0.1);
      const { bodies } = view['match']!.robots[0]!;
      const random = createRandom(5);
      for (let step = 0; step < 90; step++) {
        const isZoom = step < 25 || random() < 0.4;
        if (isZoom) view.zoom(0.88, width * (0.5 + 0.4 * random()), height * random());
        else view.turn(0.5 * height * (random() - 0.5), 0.6 * height * (random() - 0.5));
        for (let i = 0; i < 12; i++) {
          view.render((now += 1000 / 60));
          expect(Math.min(...bodies.map(gapTo)), id).toBeGreaterThan(cutAt());
        }
      }
    }
  });

  it('still lets the hand come near enough to see a screw', () => {
    view.resize(1366, 641, 16);
    for (const { id } of ROBOTS) {
      view.showIdle(id);
      run(0.1);
      for (let step = 0; step < 25; step++) view.zoom(0.87, 1366 * 0.73, 641 * 0.45);
      run(1);
      const gap = Math.min(...view['match']!.robots[0]!.bodies.map(gapTo));
      const lines = 641 / (2 * gap * Math.tan((eyeOnScreen().camera.fov * Math.PI) / 360));
      // The head of an M3 screw is 5.5 mm wide.
      expect(0.0055 * lines, id).toBeGreaterThan(25);
    }
  });

  describe('in a full hall', () => {
    const statusAt = (total: number, remaining: number): SessionStatus =>
      ({ elapsed: 0, remaining, scores: { blue: { total } } }) as unknown as SessionStatus;
    const boardOf = (): unknown => view['venue']['board'].mesh.material.uniforms['strokes']!.value;
    const options = { pieceLook: 'colour', camera: 'driver', aimGuide: true } as const;
    /** A view of its own, as the page has it at the beginning. */
    const openView = (quality: 'fast' | 'balanced'): View =>
      new View(
        { addEventListener() {}, removeEventListener() {} } as unknown as HTMLCanvasElement,
        { ...options, quality, crowd: true },
      );
    /** Draws until this is true. The graphics card answers between two pictures. */
    const drawUntil = (one: View, isDone: () => boolean): Promise<void> =>
      vi.waitFor(
        () => {
          one.render((now += 1000 / 60));
          expect(isDone()).toBe(true);
        },
        { timeout: 20_000, interval: 1 },
      );
    beforeEach(async () => {
      view.setOptions({ ...options, quality: 'balanced', crowd: true });
      start();
      await view.firstPicture();
    });

    it('shows the time and the score of the match, and in a replay those of its moment', () => {
      view.push(scene, statusAt(140, 61), now);
      expect(boardOf()).toEqual(strokesFor(statusAt(140, 61)));
      view.show(scene, statusAt(40, 122));
      run(0.1);
      expect(boardOf()).toEqual(strokesFor(statusAt(40, 122)));
      view.push(scene, statusAt(140, 60), now);
      expect(boardOf()).toEqual(strokesFor(statusAt(140, 60)));
    });

    it('sends everybody home for the menu, for a practice and for the lowest quality', () => {
      const seen = (): number => view['venue'].group.children.filter((mesh) => mesh.visible).length;
      const all = seen();
      expect(all).toBeGreaterThan(5);
      view.setOptions({ ...options, quality: 'fast', crowd: true });
      expect(seen()).toBe(0);
      view.setOptions({ ...options, quality: 'balanced', crowd: true });
      expect(seen()).toBe(all);
      view.setOptions({ ...options, quality: 'balanced', crowd: false });
      expect(seen()).toBe(0);
      view.setOptions({ ...options, quality: 'balanced', crowd: true });
      view.showIdle(robots[0]);
      expect(seen()).toBe(0);
    });

    it('is there in both halves, but not in the small picture of a hand', () => {
      view.load(setup, ['blue', 'red']);
      const { all } = view['seats'];
      expect(all).toHaveLength(2);
      const things = view['venue'].group.children.filter((mesh) => mesh.visible);
      expect(things.length).toBeGreaterThan(3);
      for (const mesh of things) {
        for (const { camera, inset } of all) {
          expect(mesh.layers.test(camera.layers)).toBe(true);
          expect(mesh.layers.test(inset.camera.layers)).toBe(false);
        }
      }
    });

    it('gets ready in the menu: built, and drawn once where nobody sees it', async () => {
      const next = openView('balanced');
      const venue = next['venue'];
      next.showIdle(robots[0]);
      // The robots come first. That takes long, and here they are done.
      vi.spyOn(next['shelf'], 'work').mockReturnValue(true);
      const isDrawn = (): boolean => venue['built'].size === PARTS.length && !venue['unseen'].size;
      await drawUntil(next, isDrawn);
      expect(venue.group.children.some((mesh) => mesh.visible)).toBe(false);
      next.dispose();
    });

    it('is complete in the first picture of a match that starts at once', async () => {
      const next = openView('balanced');
      next.load(setup, ['blue']);
      next.push(scene, statusAt(0, 180), now);
      let answers = 0;
      const page = setInterval(() => answers++);
      await next.firstPicture();
      clearInterval(page);
      expect(answers, 'the page can answer in the meantime').toBeGreaterThan(3);
      expect(next['venue'].group.children.every((mesh) => mesh.visible)).toBe(true);
      next.dispose();
    });

    it('stays as it is when the same robots start again', async () => {
      const venue = view['venue'];
      const before = [...venue.group.children];
      const work = vi.spyOn(venue, 'work');
      asked.isFinished = false;
      let isDone = false;
      view.load(setup, ['blue']);
      const first = view.firstPicture().then(() => (isDone = true));
      await new Promise((go) => setTimeout(go));
      expect(isDone, 'nobody waits').toBe(true);
      asked.isFinished = true;
      await first;
      view.push(scene, statusAt(0, 180), now);
      view.render((now += 16));
      expect(work).not.toHaveBeenCalled();
      expect(venue.group.children).toEqual(before);
      expect(before.every((mesh) => mesh.visible)).toBe(true);
    });

    it('fills up in the middle of a match when the player wants a better picture', async () => {
      const next = openView('fast');
      const venue = next['venue'];
      next.load(setup, ['blue']);
      next.push(scene, statusAt(0, 180), now);
      expect(venue.isReady).toBe(true);
      next.setOptions({ ...options, quality: 'balanced', crowd: true });
      expect(venue.isReady).toBe(false);
      await drawUntil(next, () => venue.isReady && venue.group.children.every((m) => m.visible));
      next.dispose();
    });
  });

  describe('in a replay', () => {
    const decision: Clip = {
      ...{ kind: 'penalty', team: 'blue', rule: 'P-LOOSE', points: -50, count: 1, pieces: [0] },
      ...{ time: 10, first: 10, from: 7, to: 12, at: [0, 0, 0.8] },
    };
    const live = { elapsed: 0 } as SessionStatus;
    const poseOf = (): number[] => [
      ...eyeOnScreen().camera.position.toArray(),
      ...eyeOnScreen().camera.quaternion.toArray(),
    ];
    const moved = (x: number): SceneFrame => ({
      ...scene,
      pieces: scene.pieces.map((value, i) => (i === 0 ? value + x : value)),
    });
    const pieceAt = (): number =>
      new Vector3().setFromMatrixPosition(
        view['match']!.pieces.meshes[1]!.getMatrixAt(0, matrix) ?? matrix,
      ).x;

    it('shows every picture exactly as it was, at once', () => {
      for (const x of [0.3, 0.01, 0.02]) {
        view.show(moved(x), live);
        run(0.001);
        expect(pieceAt()).toBeCloseTo(x, 5);
      }
    });

    it('shows nothing that belongs to live play, and has it back afterwards', () => {
      view.celebrate(news);
      expect(run(0.2)).toEqual(['+30']);
      expect(isAiming()).toBe(true);
      view.show(moved(0.1), live);
      expect(run(3)).toEqual([]);
      expect(painter().marks).toHaveLength(0);
      expect(isAiming()).toBe(false);
      view.push(scene, live, now);
      expect(run(0.1)).toEqual(['+30']);
      expect(isAiming()).toBe(true);
    });

    it('shows what was broken at that moment, not what is broken now', () => {
      const broken = (): string[] =>
        view['match']!.robots.flatMap(({ fittings }) =>
          fittings
            .filter(({ mesh, fitting }) => mesh.visible && fitting.isBroken)
            .map(({ fitting }) => fitting.breaks!),
        );
      const chain = { red: { hardHits: 1, hitAgo: 0, broken: ['left-front-chain'], worn: [] } };
      const later = { elapsed: 9, damage: chain } as unknown as SessionStatus;
      view.push(scene, later, now);
      run(0.1);
      expect(broken()).toEqual(['left-front-chain']);
      view.show(moved(0.1), live);
      run(0.1);
      expect(broken()).toEqual([]);
      view.show(moved(0.2), later);
      run(0.1);
      expect(broken()).toEqual(['left-front-chain']);
    });

    it('goes to the spot with the first picture of the scene, and back with the match', () => {
      const match = poseOf();
      view.lookAt(decision, scene);
      run(0.1);
      expect(poseOf()).toEqual(match);
      view.show(moved(0.1), live);
      run(0.02);
      const spot = poseOf();
      expect(Math.hypot(spot[0]! - 0, spot[1]!, spot[2]! - 0.8)).toBeLessThan(1.5);
      view.turn(200, 0);
      run(1);
      expect(poseOf()).not.toEqual(spot);
      expect(view.isFree()).toBe(false);
      view.push(scene, live, now);
      run(2);
      poseOf().forEach((value, i) => expect(value).toBeCloseTo(match[i]!, 2));
    });

    it('lights the pieces and robots of the decision, and nothing after it', () => {
      const lit = (): number =>
        view['replay']['spot']['allCopies']().reduce((sum, { mesh }) => sum + mesh.count, 0);
      const robots = (): number => view['match']!.robots[0]!.bodies[0]!.renderOrder;
      view.show(scene, live);
      view.mark(decision);
      run(0.5);
      expect(lit()).toBe(1);
      view.mark(null);
      run(0.5);
      expect(lit()).toBe(0);
      view.mark({ ...decision, rule: 'P-TOUCH', pieces: [] });
      run(0.5);
      expect(robots()).toBeGreaterThan(0);
      view.push(scene, live, now);
      run(0.02);
      expect(robots()).toBe(0);
    });

    it('draws no outline round people and things in the hall', async () => {
      view.setOptions({
        quality: 'balanced',
        pieceLook: 'colour',
        camera: 'driver',
        aimGuide: true,
        crowd: true,
      });
      view.load(setup, ['blue']);
      const status = { elapsed: 0, remaining: 180, scores: {} } as SessionStatus;
      view.push(scene, status, now);
      await view.firstPicture();
      view.show(scene, status);
      view.mark(decision);
      run(0.5);
      expect(asked.outlined.length).toBeGreaterThan(0);
      expect(asked.outlined.filter(({ userData }) => !userData.role)).toHaveLength(0);
    });

    it('leaves nothing dark or lit behind when it is closed at the decision', () => {
      const traces = (): Mesh[] => {
        const left: Mesh[] = [];
        view['replay']['spot'].group.traverseVisible(
          (thing) => thing instanceof Mesh && left.push(thing),
        );
        const parts = (view['match']?.robots ?? []).flatMap(({ bodies }) => bodies);
        return [...left, ...parts.filter(({ renderOrder }) => renderOrder > 0)];
      };
      const back = {
        'the match': () => view.push(scene, live, now),
        'the menu': () => view.showIdle(robots[0]),
        'a new match': start,
      };
      for (const [place, goTo] of Object.entries(back)) {
        start();
        view.show(scene, live);
        view.mark({ ...decision, rule: 'P-CROSS' });
        run(0.5);
        view.mark({ ...decision, rule: 'P-FIELD' });
        run(0.1);
        expect(traces().length, place).toBeGreaterThan(1);
        goTo();
        run(1 / 60);
        expect(traces(), place).toEqual([]);
        expect(painter().counts, place).toEqual([]);
      }
    });

    it('counts the pieces when there are too many', () => {
      view.show(scene, live);
      view.mark({ ...decision, rule: 'P-FIELD' });
      run(0.5);
      expect(painter().counts).toMatchObject([{ text: '1', isLast: true, strength: 1 }]);
    });
  });

  it('forgets the points of the seconds that a match went back, also in the pause', () => {
    view.celebrate(news);
    expect(run(0.2)).toEqual(['+30']);
    view.pause(true);
    view.forget();
    expect(run(0.1)).toEqual([]);
    view.pause(false);
    expect(run(0.1)).toEqual([]);
    view.celebrate(news);
    expect(run(0.2)).toEqual(['+30']);
  });

  it('holds no more after many matches than after the first ones', () => {
    const [own, ...others] = ROBOTS.map(({ id }) => id);
    const show = (status: object): void => {
      view.push(scene, { elapsed: now / 1000, scores: {}, ...status } as SessionStatus, now);
      run(0.1);
    };
    const round = (): number => {
      // In the menu, with a look at every robot.
      for (const id of [...others, own!]) {
        view.showIdle(id);
        run(0.05);
      }
      // A match in which a chain jumps off, a robot is rescued and the referee is asked.
      start();
      show({ damage: { red: { hardHits: 1, hitAgo: 0, broken: ['left-front-chain'], worn: [] } } });
      show({ rescues: { red: { since: 1 } } });
      view.show(scene, { elapsed: 0 } as SessionStatus);
      view.mark({
        ...{ kind: 'penalty', team: 'blue', rule: 'P-LOOSE', points: -50, count: 1, pieces: [0] },
        ...{ time: 10, first: 10, from: 7, to: 12, at: [0, 0, 0.8] },
      });
      run(0.5);
      // A drill against the best run.
      const area = { minX: -1, maxX: -0.9, minZ: -1, maxZ: -0.9 };
      view.load({ pieces: [], robots: [setup.robots[0]!] }, ['blue']);
      const poseAt = (): Float32Array => scene.robots[0]!;
      view.setGhost(packTrack(own!, 'blue', { seconds: 9, poseAt }));
      const drill = { value: 1, marks: [{ kind: 'goal', area }] };
      const alone = { pieces: new Float32Array(), robots: [scene.robots[0]!] };
      view.push(alone, { elapsed: 1, drill } as unknown as SessionStatus, now);
      run(0.5);
      return asked.held.size;
    };
    const first = round();
    expect([round(), round()]).toEqual([first, first]);
  });

  it('celebrates nothing in the menu', () => {
    view.showIdle(robots[0]);
    view.celebrate(news);
    expect(run(0.2)).toEqual([]);
    expect(painter().marks).toHaveLength(0);
  });

  describe('with two players', () => {
    const [left, right] = [0, 1];
    const eye = (seat: number): Eye => view['seats'].all[seat]!;
    const texts = (seat: number): string[] =>
      (eye(seat).effects['painter'] as Recorder).drawn.map(({ text }) => text);
    const words = (seat: number): string[] =>
      (eye(seat).effects['painter'] as Recorder).drawn.map(({ word }) => word);
    const at = (seat: number): number[] => eye(seat).camera.position.toArray();

    beforeEach(() => {
      view.load(setup, ['blue', 'red']);
      view.push(scene, { elapsed: 0 } as SessionStatus, now);
      run(0.1);
    });

    it('draws a half for each of them, the first one on the left', () => {
      expect(asked.halves).toEqual([
        { at: [0, 638], camera: eye(left).camera },
        { at: [642, 638], camera: eye(right).camera },
      ]);
      expect([eye(left), eye(right)].map(({ camera }) => camera.aspect)).toEqual([
        638 / 720,
        638 / 720,
      ]);
      expect([0, 1279].map((x) => view.playerAt(x))).toEqual(['blue', 'red']);
    });

    it('shows nobody the ring and the news of the other one', () => {
      const seen: boolean[][] = [];
      const draw = vi.spyOn(view['renderer'], 'render').mockImplementation(() => {
        seen.push([eye(left), eye(right)].map(({ group }) => group.visible));
      });
      view.render((now += 1000 / 60));
      draw.mockRestore();
      expect(seen).toEqual([
        [true, false],
        [false, true],
      ]);
      expect([eye(left), eye(right)].every(({ aim }) => aim.group.visible)).toBe(true);
    });

    it('names the other person by colour', () => {
      view.celebrate([moment({ kind: 'penalty', points: -50, rule: 'P-CROSS', at: [0, 0, 0] })]);
      run(0.2);
      expect([texts(left), texts(right)]).toEqual([['\u221250'], ['\u221250']]);
      expect([words(left), words(right)]).toEqual([['YOU'], ['BLUE']]);
    });

    it('gives each of them a camera and a ring of their own', () => {
      const before = at(left);
      const options = {
        quality: 'fast',
        pieceLook: 'colour',
        camera: 'top',
        aimGuide: true,
      } as const;
      view.setOptions({ ...options, friend: { camera: 'claw', aimGuide: false } });
      run(2);
      expect(at(left)).toEqual(before);
      expect(at(right)[1]).toBeLessThan(1);
      expect([eye(left), eye(right)].map(({ aim }) => aim.group.visible)).toEqual([true, false]);
    });

    it('turns and zooms only the half that is in the hand', () => {
      const before = at(left);
      view.turn(100, 0, 'red');
      run(0.5);
      expect([view.isFree('blue'), view.isFree('red')]).toEqual([false, true]);
      expect(at(left)).toEqual(before);
      view.zoom(1.1, 100, 300);
      expect(view.isFree('blue')).toBe(true);
      expect([view.letGo('red'), view.letGo('red')]).toEqual([true, false]);
      expect(view.isFree('blue')).toBe(true);
    });

    it('replays in one picture, and leaves both cameras as they were', () => {
      view.turn(100, 0, 'red');
      run(1);
      const before = [at(left), at(right)].flat();
      view.lookFrom('chase', 'red');
      run(0.05);
      // The match stays on the screen until the first picture of the replay is there.
      expect(asked.halves).toHaveLength(2);
      view.show(scene, { elapsed: 0 } as SessionStatus);
      asked.halves = [];
      run(0.001);
      expect(asked.halves).toMatchObject([{ camera: view['replay'].eye.camera }]);
      const watched = view['replay'].eye.camera.position;
      expect(watched.distanceTo(new Vector3(...scene.robots[1]!))).toBeLessThan(2);
      view.push(scene, { elapsed: 0 } as SessionStatus, now);
      run(0.05);
      expect(asked.halves).toHaveLength(2);
      [at(left), at(right)].flat().forEach((x, i) => expect(x).toBeCloseTo(before[i]!, 1));
      expect(view.isFree('red')).toBe(true);
    });

    it('opens the small picture of the hand only for the one who sets something down', () => {
      const seat = eye(right);
      const spot = CONTAINER_SPOTS.find(({ team }) => team === 'red')!;
      const robot = getRobot(robots[right]!);
      const { subject } = standAt(robot, 'place-1', spot);
      const [x, , z] = subject.robot;
      const pose = { x, z, heading: subject.heading };
      const atContainer: SceneFrame = {
        ...scene,
        robots: [scene.robots[left]!, placeRobot(robot, pose, posePositions(robot, 'place-1'))],
      };
      const look = (camera: CameraMode): void => {
        const both = { quality: 'fast', pieceLook: 'colour', camera, aimGuide: true } as const;
        view.setOptions({ ...both, friend: { camera, aimGuide: true } });
        run(0.5);
      };
      const pictures = (): unknown[] => asked.halves.map(({ camera }) => camera);
      const halves = [eye(left).camera, seat.camera];

      look('driver');
      expect(pictures()).toEqual(halves);
      view.push(atContainer, { elapsed: 0 } as SessionStatus, now);
      run(0.5);
      expect(pictures()).toEqual([...halves, seat.inset.camera]);
      const [from, width] = asked.halves[2]!.at;
      expect(from).toBeGreaterThan(642);
      expect(from! + width!).toBeLessThan(1280);

      look('chase');
      expect(pictures(), 'the other cameras see the container themselves').toEqual(halves);
      look('driver');
      expect(pictures()).toHaveLength(3);
      view.goRound(null, { left: 0.4, bottom: 0 }, 'red');
      run(2);
      expect(pictures(), 'nobody drives on the result').toEqual([seat.camera]);
    });

    it('ends in one picture of the winner', () => {
      view.goRound(null, { left: 0.4, bottom: 0 }, 'red');
      run(2);
      expect(asked.halves).toEqual([{ at: [0, 1280], camera: eye(right).camera }]);
      expect(eye(right).camera.aspect).toBe(1280 / 720);
      start();
      run(0.1);
      asked.halves = [];
      run(0.001);
      expect(asked.halves).toMatchObject([{ camera: eye(left).camera }]);
    });
  });
});
