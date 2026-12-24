/**
 * Keeps every robot that was drawn once: about 6 MB each. Changing the robot in the menu and
 * starting a match then take no time.
 */
import type { BufferGeometry } from 'three';
import { getRobot, ROBOTS } from '../../robots/index';
import type { Team } from '../../spec/field';
import { shadeMore } from '../shade/later';
import { robotBuilder } from './index';
import type { Draw, RobotLook } from './types';

/** Vertices to shade before the clock is read again. */
const PORTION = 400;

export type DrawnRobot = RobotLook<BufferGeometry>;

interface Place {
  readonly look: { parts: Record<string, BufferGeometry>; wheels: Record<string, BufferGeometry> };
  /** Shapes that are not drawn yet. */
  readonly missing: { group: 'parts' | 'wheels'; id: string; draw: Draw }[];
}

export class RobotShelf {
  private readonly places = new Map<string, Place>();
  /** Shapes that still need their soft shade, the most urgent first. */
  private unshaded: BufferGeometry[] = [];

  /** A robot to show now. Its soft shade follows with `work`. */
  get(robotId: string, team: Team): DrawnRobot {
    const place = this.place(robotId, team);
    while (place.missing.length > 0) this.drawOne(place);
    const urgent = new Set(shapesOf(place.look));
    const rest = this.unshaded.filter((shape) => !urgent.has(shape));
    this.unshaded = [...this.unshaded.filter((shape) => urgent.has(shape)), ...rest];
    return place.look;
  }

  /**
   * Uses about this many milliseconds to shade what is drawn, and then to draw the robots that may
   * be chosen next. True when nothing is left to do.
   */
  work(ms: number, team: Team): boolean {
    const end = performance.now() + ms;
    do {
      const shape = this.unshaded[0];
      if (shape) {
        if (shadeMore(shape, PORTION)) this.unshaded.shift();
        continue;
      }
      const next = ROBOTS.map(({ id }) => this.place(id, team)).find((p) => p.missing.length > 0);
      if (!next) return true;
      this.drawOne(next);
    } while (performance.now() < end);
    return false;
  }

  /** Gives this robot all of its shade, however long it takes. */
  finish(robotId: string, team: Team): void {
    const shapes = new Set(shapesOf(this.get(robotId, team)));
    for (const shape of shapes) shadeMore(shape);
    this.unshaded = this.unshaded.filter((shape) => !shapes.has(shape));
  }

  dispose(): void {
    for (const { look } of this.places.values()) for (const s of shapesOf(look)) s.dispose();
    this.places.clear();
    this.unshaded = [];
  }

  private place(robotId: string, team: Team): Place {
    const key = `${robotId} ${team}`;
    let place = this.places.get(key);
    if (!place) {
      const plan = robotBuilder(robotId)(getRobot(robotId), team);
      const missing = (['parts', 'wheels'] as const).flatMap((group) =>
        Object.entries(plan[group]).map(([id, draw]) => ({ group, id, draw })),
      );
      place = { look: { parts: {}, wheels: {} }, missing };
      this.places.set(key, place);
    }
    return place;
  }

  private drawOne({ look, missing }: Place): void {
    const { group, id, draw } = missing.shift()!;
    const shape = draw();
    // Wheels can share one shape.
    if (!shapesOf(look).includes(shape)) this.unshaded.push(shape);
    look[group][id] = shape;
  }
}

const shapesOf = ({ parts, wheels }: DrawnRobot): BufferGeometry[] => [
  ...Object.values(parts),
  ...Object.values(wheels),
];
