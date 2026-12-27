/**
 * Keeps every shape that was drawn once: about 20 MB for all robots in both colours. Changing the
 * robot in the menu and starting a match then take no time.
 */
import type { BufferGeometry } from 'three';
import { getRobot, ROBOTS } from '../../robots/index';
import { otherTeam, type Team } from '../../spec/field';
import { portions } from '../breathe';
import { shadeAlike, shadeMore } from '../shade/later';
import type { Steps } from '../steps';
import { robotBuilder } from './index';
import type { Draw, RobotLook } from './types';

/** Vertices to shade before the clock is read again. */
const PORTION = 400;

export type DrawnRobot = RobotLook<BufferGeometry>;

const GROUPS = ['parts', 'wheels', 'gears', 'fittings'] as const;
type Group = (typeof GROUPS)[number];

interface Place {
  readonly look: Record<Group, Record<string, BufferGeometry>> &
    Pick<RobotLook, 'gearing' | 'fitting'>;
  /** Shapes that are not drawn yet. */
  readonly missing: Missing[];
}

interface Missing {
  readonly group: Group;
  readonly id: string;
  readonly draw: Draw;
  readonly key: string;
  readonly team: Team;
  /** A large shape that somebody has begun to draw. */
  begun?: Steps<BufferGeometry>;
}

export class RobotShelf {
  private readonly places = new Map<string, Place>();
  /** Every shape by its key, and by its team if it is painted. */
  private readonly shapes = new Map<string, BufferGeometry>();
  /** Shapes that still need their soft shade, the most urgent first. */
  private unshaded: BufferGeometry[] = [];

  /** Draws a robot that will be shown soon, in portions. */
  async draw(robotId: string, team: Team): Promise<void> {
    const place = this.place(robotId, team);
    const rest = portions();
    while (place.missing.length > 0) {
      this.drawMore(place);
      await rest();
    }
  }

  /** A robot to show now. Its soft shade follows with `work`. */
  get(robotId: string, team: Team): DrawnRobot {
    const place = this.place(robotId, team);
    while (place.missing.length > 0) this.drawMore(place);
    const urgent = new Set(shapesOf(place.look));
    const rest = this.unshaded.filter((shape) => !urgent.has(shape));
    this.unshaded = [...this.unshaded.filter((shape) => urgent.has(shape)), ...rest];
    return place.look;
  }

  /**
   * Uses about this many milliseconds to shade what is drawn, and then to draw what may be needed
   * next: the other robots of this team, then those of its opponent. True when nothing is left.
   */
  work(ms: number, team: Team): boolean {
    const end = performance.now() + ms;
    do {
      const shape = this.unshaded[0];
      if (shape) {
        if (shadeMore(shape, PORTION)) this.unshaded.shift();
        continue;
      }
      const next = [team, otherTeam(team)]
        .flatMap((side) => ROBOTS.map(({ id }) => this.place(id, side)))
        .find(({ missing }) => missing.length > 0);
      if (!next) return true;
      this.drawMore(next);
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
    for (const shape of this.shapes.values()) shape.dispose();
    this.shapes.clear();
    this.places.clear();
    this.unshaded = [];
  }

  private place(robotId: string, team: Team): Place {
    const name = `${robotId} ${team}`;
    let place = this.places.get(name);
    if (!place) {
      const plan = robotBuilder(robotId)(getRobot(robotId), team);
      const missing = GROUPS.flatMap((group) =>
        Object.entries(plan[group]).map(([id, draw]): Missing => ({
          group,
          id,
          draw,
          key: draw.key ?? `${robotId} ${id}`,
          team,
        })),
      );
      const { gearing, fitting } = plan;
      place = {
        look: { parts: {}, wheels: {}, gears: {}, fittings: {}, gearing, fitting },
        missing,
      };
      this.places.set(name, place);
    }
    return place;
  }

  /** The next shape, or one step of it. */
  private drawMore({ look, missing }: Place): void {
    const next = missing[0]!;
    const { group, id, draw, key, team } = next;
    const name = draw.painted ? `${key} ${team}` : key;
    let shape = this.shapes.get(name);
    if (!shape) {
      if (draw.steps) {
        next.begun ??= draw.steps();
        const { done, value } = next.begun.next();
        if (!done) return;
        shape = value;
      } else shape = draw();
      const twin = draw.painted ? this.shapes.get(`${key} ${otherTeam(team)}`) : undefined;
      if (twin) shadeAlike(shape, twin);
      this.shapes.set(name, shape);
      this.unshaded.push(shape);
    }
    look[group][id] = shape;
    missing.shift();
  }
}

const shapesOf = (look: DrawnRobot): BufferGeometry[] =>
  GROUPS.flatMap((group) => Object.values(look[group]));
