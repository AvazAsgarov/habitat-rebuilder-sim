import { Matrix4, Texture, Vector3, WebGLRenderTarget, type Mesh } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Moment, SessionStatus } from '../modes/types';
import { getRobot, ROBOTS } from '../robots/index';
import { posePositions } from '../robots/placing';
import { createRandom } from '../shared/random';
import type { SceneFrame, WorldSetup } from '../sim/types';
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
/** Metres from the camera to the box round a drawn part, 0 inside of it. */
const gapTo = ({ geometry, matrix }: Mesh): number =>
  geometry.boundingBox!.distanceToPoint(
    view['camera'].position.clone().applyMatrix4(new Matrix4().copy(matrix).invert()),
  );
/** Metres to the farthest corner of the plane where the picture begins. What is nearer is cut open. */
const cutAt = (): number => {
  const camera = view['camera'];
  camera.updateMatrixWorld();
  const corners = [-1, 1].flatMap((x) => [-1, 1].map((y) => new Vector3(x, y, -1)));
  return Math.max(...corners.map((at) => at.unproject(camera).distanceTo(camera.position)));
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

  it.each([
    [1366, 641],
    [640, 360],
  ])('never cuts a robot in the menu open, however a hand holds it (%i x %i)', (width, height) => {
    view.resize(width, height);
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
    view.resize(1366, 641);
    for (const { id } of ROBOTS) {
      view.showIdle(id);
      run(0.1);
      for (let step = 0; step < 25; step++) view.zoom(0.87, 1366 * 0.73, 641 * 0.45);
      run(1);
      const gap = Math.min(...view['match']!.robots[0]!.bodies.map(gapTo));
      const lines = 641 / (2 * gap * Math.tan((view['camera'].fov * Math.PI) / 360));
      // The head of an M3 screw is 5.5 mm wide.
      expect(0.0055 * lines, id).toBeGreaterThan(25);
    }
  });

  it('celebrates nothing in the menu', () => {
    view.showIdle(robots[0]);
    view.celebrate(news);
    expect(run(0.2)).toEqual([]);
    expect(asked.painter!.marks).toHaveLength(0);
  });
});
