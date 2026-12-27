/** A World without physics: it shows a hand-made scene and remembers what it was asked to do. */
import { STRIDE } from '../../sim/frame';
import {
  RATE,
  type RobotCommand,
  type SavedWorld,
  type SceneFrame,
  type World,
  type WorldSetup,
  type WorldState,
} from '../../sim/types';
import type { Team } from '../../spec/field';
import type { Scene } from './scene';

const RESCUE_SECONDS = 5;

export class FakeWorld implements World {
  readonly rate = RATE;
  readonly steps: Partial<Record<Team, RobotCommand>>[] = [];
  readonly saved: { tick: number; released: boolean }[] = [];
  disposed = false;
  off = false;
  private rescueEnds = new Map<Team, number>();
  private readonly waysBack = new Map<SavedWorld, () => void>();

  constructor(
    readonly setup: WorldSetup,
    /** What the world looks like at a time in seconds. */
    private readonly show: (time: number) => Scene,
  ) {}

  step(commands: Partial<Record<Team, RobotCommand>>): void {
    this.steps.push(commands);
  }

  observe(): WorldState {
    const tick = this.steps.length;
    const time = tick / this.rate;
    const state = this.show(time).state(time);
    const robots = state.robots.map((robot) => {
      const left = (this.rescueEnds.get(robot.team) ?? 0) - time;
      return left > 0 ? { ...robot, rescueIn: left } : robot;
    });
    return { ...state, tick, robots };
  }

  /** Every number of a frame is the tick it was taken at. */
  frame(into?: SceneFrame): SceneFrame {
    const frame = into ?? {
      pieces: new Float32Array(this.setup.pieces.length * STRIDE),
      robots: this.setup.robots.map(() => new Float32Array(9 * STRIDE)),
    };
    for (const numbers of [frame.pieces, ...frame.robots]) numbers.fill(this.steps.length);
    return frame;
  }

  rescue(team: Team): void {
    this.rescueEnds.set(team, this.steps.length / this.rate + RESCUE_SECONDS);
  }

  switchOff(): void {
    this.off = true;
    this.rescueEnds.clear();
  }

  save(): SavedWorld {
    const { off, rescueEnds } = this;
    const entry = { tick: this.steps.length, released: false };
    this.saved.push(entry);
    const saved = { tick: entry.tick, release: () => void (entry.released = true) };
    const ends = [...rescueEnds];
    this.waysBack.set(saved, () => {
      this.steps.length = saved.tick;
      this.off = off;
      this.rescueEnds = new Map(ends);
    });
    return saved;
  }

  restore(saved: SavedWorld): void {
    this.waysBack.get(saved)!();
  }

  dispose(): void {
    this.disposed = true;
  }
}
