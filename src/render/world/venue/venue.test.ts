import { Mesh, type BufferGeometry, type Material, type ShaderMaterial, type Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Moment } from '../../../modes/types';
import { add, type Vec3 } from '../../../shared/math';
import { FIELD_SIZE, START_POSES, TEAMS, WALL_THICKNESS } from '../../../spec/field';
import { createRig, USUAL_EDGES, type CameraPose, type Subject } from '../../cameras';
import { FreeRig } from '../../free-camera';
import { project } from '../../testing';
import { HALL } from '../windows';
import type { Person } from './crowd';
import { BOARD } from './furniture';
import { Venue } from './index';
import { PARTS } from './parts';
import { BOARD_PLACE, crewsOf, pitsOf, ringOf, sittersOf, stepsOf, watchersOf } from './plan';
import { isOnFloor, POSES } from './poses';
import { MOST } from './scenery';
import { MODELS } from './wardrobe';

const LIMIT = 1.5;
const DT = 1 / 60;
const TREE = [{ kind: 'gain', rule: 'S-TREE' }] as unknown as readonly Moment[];
const meshesOf = (venue: Venue): Mesh<BufferGeometry, Material>[] =>
  venue.group.children.filter((child) => child instanceof Mesh) as Mesh<BufferGeometry, Material>[];
/** Sway, turn, arms and height of everybody, one after the other. */
const movesOf = (venue: Venue): number[] =>
  meshesOf(venue).flatMap(({ material }) => {
    const moves = (material as ShaderMaterial).uniforms?.['moves']?.value as Float32Array;
    return moves ? Array.from(moves) : [];
  });
const armsOf = (venue: Venue): number[] => movesOf(venue).filter((_, i) => i % 4 === 2);
const open = (isCalm = false): Venue => {
  const venue = new Venue(() => isCalm);
  venue.choose(true, LIMIT);
  venue.begin(['blue', 'red']);
  while (!venue.isReady) venue.work(Infinity);
  venue.rehearse(() => {});
  return venue;
};
const run = (venue: Venue, seconds: number): void => {
  for (let i = 0; i < seconds * 60; i++) venue.update(1 / 60, [0.5, 0, 0.5]);
};

describe('the plan of the hall', () => {
  const scenes = [ringOf(), watchersOf(), pitsOf(), crewsOf(), stepsOf(), sittersOf()];
  const people = scenes.flatMap((scene) => scene.people);
  const things = scenes.flatMap((scene) => scene.things);
  const edge = FIELD_SIZE / 2 + WALL_THICKNESS;

  it('leaves the field and the way round it free', () => {
    for (const { at } of [...people, ...things]) {
      expect(Math.max(Math.abs(at[0]), Math.abs(at[2])), String(at)).toBeGreaterThan(edge + 0.6);
    }
  });

  it('keeps the floor right behind the containers empty, where the drivers look', () => {
    for (const { at } of [...people, ...things]) {
      const isBehind = Math.abs(at[0]) < edge && at[2] < 0;
      if (isBehind) expect(at[2], String(at)).toBeLessThan(-edge - 1.3);
    }
  });

  describe.each(TEAMS)('the scoreboard and the driver of %s', (team) => {
    const { x, heading } = START_POSES[team];
    // From the Starting Plot to the containers.
    const places = Array.from({ length: 16 }, (_, i) => START_POSES[team].z - 0.2 * i);
    const subjects = places.map((z): Subject => {
      const robot: Vec3 = [x, 0, z];
      return { team, robot, heading, tool: robot, aspect: 16 / 9, covered: USUAL_EDGES };
    });
    const look = (pose: CameraPose, right: number, up: number): Vector3 =>
      project(pose, 16 / 9, add(BOARD_PLACE, [right, BOARD.middle + up, 0]));

    it('is in the picture when the camera is held low', () => {
      for (const subject of subjects) {
        const hand = new FreeRig(createRig('driver').update(subject, DT), 'driver', true);
        hand.turn(0, -1);
        hand.zoom(10);
        let pose = hand.update(subject, DT);
        for (let i = 0; i < 90; i++) pose = hand.update(subject, DT);
        const { x: right, y: up } = look(pose, 0, 0);
        expect(Math.abs(right), `robot at ${subject.robot[2]}`).toBeLessThan(0.9);
        expect(up, `robot at ${subject.robot[2]}`).toBeLessThan(0.9);
      }
    });

    it('never comes out from behind the match display in the usual picture', () => {
      for (const subject of subjects) {
        const pose = createRig('driver').update(subject, DT);
        for (const side of [-0.5, 0.5]) {
          const { y } = look(pose, side * BOARD.width, -BOARD.height / 2);
          expect(y, `robot at ${subject.robot[2]}`).toBeGreaterThan(1 - 2 * USUAL_EDGES.top);
        }
      }
    });
  });

  it('has no more people in one part than the shader has places for', () => {
    for (const scene of scenes) expect(scene.people.length).toBeLessThanOrEqual(MOST);
  });

  it('gives everybody room, inside the hall', () => {
    const near = (a: Person, b: Person): number =>
      Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]);
    people.forEach((person, i) => {
      const [x, , z] = person.at;
      expect(x > HALL.minX + 0.4 && x < HALL.maxX - 0.4, String(person.at)).toBe(true);
      expect(z > HALL.minZ + 0.4 && z < HALL.maxZ - 0.4, String(person.at)).toBe(true);
      for (const other of people.slice(i + 1)) expect(near(person, other)).toBeGreaterThan(0.42);
    });
  });
});

describe('whoever sits', () => {
  // What stands in the way of a camera goes away group by group.
  it.each([
    ['at the table of the referee', watchersOf(), ringOf()],
    ['at the tables of the teams', crewsOf(), pitsOf()],
    ['on the steps', sittersOf(), stepsOf()],
  ])('leaves the picture together with the seat: %s', (_, { people }, { things }) => {
    // The floor needs no seat.
    const seated = people.filter(({ model }) => {
      const { pose } = MODELS[model]!;
      return POSES[pose].hips[1] < 0.7 && !isOnFloor(pose);
    });
    expect(seated.length).toBeGreaterThan(0);
    const seats = things.filter(({ name }) => name === 'chair' || name === 'steps');
    for (const { at, home } of seated) {
      const isOnIt = seats.some((seat) => {
        const reach = seat.name === 'steps' ? 5 : 0.2;
        return (
          Math.hypot(seat.at[0] - at[0], seat.at[2] - at[2]) < reach &&
          seat.home?.[0] === home[0] &&
          seat.home?.[1] === home[1]
        );
      });
      expect(isOnIt, String(at)).toBe(true);
    }
  });
});

describe('the hall', () => {
  let venue: Venue;
  beforeAll(() => {
    venue = open();
  });

  it('is built once and stays the same through many matches', () => {
    const before = meshesOf(venue);
    const kept = before.map(({ geometry, material }) => [geometry, material]);
    for (let match = 0; match < 20; match++) {
      venue.choose(false, LIMIT);
      expect(meshesOf(venue).some(({ visible }) => visible)).toBe(false);
      venue.choose(true, LIMIT);
      venue.begin(match % 2 === 0 ? ['blue'] : ['blue', 'red']);
      venue.work(Infinity);
    }
    const after = meshesOf(venue);
    expect(after).toEqual(before);
    expect(after.map(({ geometry, material }) => [geometry, material])).toEqual(kept);
    expect(after.every(({ visible }) => visible)).toBe(true);
  });

  it('needs few draws and moderate shapes', () => {
    const meshes = meshesOf(venue);
    expect(meshes.length).toBeLessThanOrEqual(2 * PARTS.length + 1);
    const triangles = meshes.reduce((sum, { geometry }) => sum + geometry.index!.count / 3, 0);
    expect(triangles).toBeLessThan(180_000);
  });

  it('is calm: nobody lifts an arm or leaves the floor for nothing', () => {
    const calm = open();
    let last = movesOf(calm);
    /** Fastest sway and turn in radians for each second, highest arm and highest jump. */
    const most = [0, 0, 0, 0];
    for (let i = 0; i < 60 * 60; i++) {
      calm.update(1 / 60, [Math.sin(i / 50), 0, Math.cos(i / 70)]);
      const moves = movesOf(calm);
      moves.forEach((value, k) => {
        const kind = k % 4;
        const size = kind < 2 ? Math.abs(value - last[k]!) * 60 : Math.abs(value);
        most[kind] = Math.max(most[kind]!, size);
      });
      last = moves;
    }
    expect(most[0]).toBeLessThan(0.1);
    expect(most[1]).toBeLessThan(3);
    expect(most.slice(2)).toEqual([0, 0]);
    calm.dispose();
  });

  it('is happy about a finished tree, and calm again after a few seconds', () => {
    run(venue, 1);
    venue.celebrate([{ kind: 'gain', rule: 'S-BLOCK1' }] as unknown as readonly Moment[]);
    run(venue, 1);
    expect(Math.max(...armsOf(venue))).toBeCloseTo(0, 5);
    venue.celebrate(TREE);
    run(venue, 1.2);
    const lifted = armsOf(venue).filter((arm) => arm > 0.5).length;
    expect(lifted).toBeGreaterThan(5);
    expect(lifted).toBeLessThan(armsOf(venue).length * 0.6);
    run(venue, 6);
    expect(Math.max(...armsOf(venue))).toBeLessThan(0.01);
  });

  it('stands still in a pause, and for somebody who asked for less movement', () => {
    const before = movesOf(venue);
    venue.pause(true);
    run(venue, 20);
    expect(movesOf(venue)).toEqual(before);
    venue.pause(false);

    const still = open(true);
    still.celebrate(TREE);
    run(still, 20);
    expect(movesOf(still).every((value) => value === 0)).toBe(true);
    still.dispose();
  });

  it('is drawn once before anybody sees it, every part of it', () => {
    const next = new Venue(() => false);
    next.choose(true, LIMIT);
    const seen = (): Mesh[] => meshesOf(next).filter(({ visible }) => visible);
    const drawn: Mesh[] = [];
    for (const { id } of PARTS) {
      const before = seen();
      while (!next.work(Infinity));
      expect(seen(), id).toEqual(before);
      next.rehearse(() => {
        const fresh = seen().filter((mesh) => !before.includes(mesh));
        expect(fresh.some(({ frustumCulled }) => frustumCulled)).toBe(false);
        drawn.push(...fresh);
      });
    }
    expect(new Set(drawn)).toEqual(new Set(meshesOf(next)));
    expect(seen()).toHaveLength(drawn.length);
    next.rehearse(() => expect.fail('there is nothing new'));
    next.dispose();
  });

  it('is built in small steps, and gives everything back', () => {
    const next = new Venue(() => false);
    next.choose(false, LIMIT);
    let steps = 0;
    let longest = 0;
    while (meshesOf(next).length < meshesOf(venue).length && steps < 1e5) {
      // Time of the processor, because a busy machine makes every step wait.
      const before = process.cpuUsage();
      next.work(0);
      const { user, system } = process.cpuUsage(before);
      longest = Math.max(longest, (user + system) / 1000);
      steps++;
    }
    expect(steps).toBeGreaterThan(100);
    // Room for a slow machine: on ours no step takes more than a few milliseconds.
    expect(longest).toBeLessThan(150);

    const meshes = meshesOf(next);
    expect(meshes.some(({ visible }) => visible)).toBe(false);
    let released = 0;
    for (const { geometry, material } of meshes) {
      geometry.addEventListener('dispose', () => released++);
      material.addEventListener('dispose', () => released++);
    }
    next.dispose();
    expect(released).toBeGreaterThanOrEqual(2 * meshes.length);
    expect(next.group.children).toHaveLength(0);
  });
});
