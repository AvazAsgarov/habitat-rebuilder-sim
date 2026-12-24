import { Texture, Vector3, WebGLRenderTarget } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DrillStatus, Mark } from '../modes/drill';
import type { Moment, SessionStatus } from '../modes/types';
import { packTrack } from '../replay/track';
import { getRobot, ROBOTS } from '../robots/index';
import { posePositions } from '../robots/placing';
import type { Breakable, SceneFrame, WorldSetup } from '../sim/types';
import { START_POSES } from '../spec/field';
import { moment, type Recorder } from './effects/testing';
import { piecesFrame, placeRobot } from './stage';
import { View } from './view';

/** What the view asks the graphics card and the painter of the signs to do. */
const asked = vi.hoisted(() => ({ pictures: 0, painter: null as Recorder | null }));

// Everything but the graphics card is real.
vi.mock('three', async (original) => ({
  ...(await original<typeof import('three')>()),
  WebGLRenderer: class {
    shadowMap = {};
    info = { render: { calls: 0, triangles: 0 } };
    setClearColor(): void {}
    setPixelRatio(): void {}
    setSize(): void {}
    compile(): void {}
    render(): void {
      asked.pictures++;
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
  return {
    Labels: class extends testing.Recorder {
      constructor() {
        super();
        asked.painter = this;
      }
    },
  };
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

let view: View;
let now = 0;
const texts = (): string[] => asked.painter!.drawn.map(({ text }) => text);
/** Draws pictures for so many seconds. */
const run = (seconds: number): string[] => {
  for (let t = 0; t < seconds; t += 1 / 60) view.render((now += 1000 / 60));
  return texts();
};
const start = (): void => {
  view.load(setup, 'blue');
  view.push(scene, { elapsed: 0 } as SessionStatus, now);
};
const news: Moment[] = [moment({ points: 30, rule: 'S-BLOCK2', at: [-0.7, 0.04, -1.69] })];

beforeEach(() => {
  view?.dispose();
  const canvas = { addEventListener() {}, removeEventListener() {} };
  view = new View(canvas as unknown as HTMLCanvasElement, {
    quality: 'fast',
    pieceLook: 'colour',
    camera: 'top',
    aimGuide: true,
  });
  view.resize(1280, 720);
  start();
  run(0.1);
});

describe('the view', () => {
  it('shows the moments of a match and marks the opponent', () => {
    expect(texts()).toEqual([]);
    expect(asked.painter!.marks).toHaveLength(1);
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
          .map(({ fitting }) => fitting.breaks),
      );
    const whole = (): number =>
      view['match']!.robots[0]!.fittings.filter(({ mesh }) => mesh.visible).length;
    const push = (broken: readonly Breakable[]): void => {
      const damage = { red: { hardHits: 1, hitAgo: 0, broken, worn: broken } };
      view.push(scene, { elapsed: 0, damage } as unknown as SessionStatus, now);
      run(0.1);
    };
    expect(shown()).toEqual([[], []]);
    push(['left-chain', 'hand']);
    expect(shown()).toEqual([[], ['left-chain', 'hand']]);
    // Each fitting is there once, whole or broken.
    expect(whole()).toBe(3);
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
    expect(asked.painter!.marks).toHaveLength(0);
    start();
    run(0.2);
    expect(asked.painter!.marks).toHaveLength(1);
  });

  it('shows the ghost at the same moment of the race as the robot', () => {
    const robot = getRobot(robots[0]);
    const lane = scene.robots[0]!;
    /** Drives along x and stops for a moment now and then. */
    const poseAt = (t: number): Float32Array =>
      lane.map((value, i) => (i % 7 === 0 ? value + 0.4 * t + 0.05 * Math.sin(5 * t) : value));
    view.load({ ...setup, robots: [setup.robots[0]!] }, 'blue');
    view.setGhost(packTrack(robot.id, { seconds: 9, poseAt }));
    const { bodies } = view['match']!.robots[0]!;
    const parts = view['ghost']['robot'].children;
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
      if (!view['ghost']['robot'].visible) continue;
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

  it('takes the marks and the ghost of a drill away with the next match', () => {
    const goal: Mark = { kind: 'goal', area: { minX: -1, maxX: -0.9, minZ: -1, maxZ: -0.9 } };
    const drill = { value: 1, marks: [goal] } as unknown as DrillStatus;
    const shown = (): number => view['marks']['goals'].geometry.drawRange.count;
    view.push(scene, { elapsed: 0.1, drill } as SessionStatus, now);
    run(0.5);
    expect(shown()).toBeGreaterThan(0);
    start();
    run(0.1);
    expect(shown()).toBe(0);
    expect(view['ghost'].poseAt(1)).toBeNull();
  });

  it('celebrates nothing in the menu', () => {
    view.showIdle(robots[0]);
    view.celebrate(news);
    expect(run(0.2)).toEqual([]);
    expect(asked.painter!.marks).toHaveLength(0);
  });
});
