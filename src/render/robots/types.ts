import type { BufferGeometry } from 'three';
import type { Quat, Vec3 } from '../../shared/math';
import type { RobotDefinition } from '../../robots/types';
import type { Breakable } from '../../sim/types';
import type { Team } from '../../spec/field';
import { allAtOnce, type Steps } from '../steps';

/** Draws one shape. A whole robot at once would hold up the picture. */
export interface Draw {
  (): BufferGeometry;
  /** The same in steps, for a shape that is so large that it would hold up the picture as well. */
  readonly steps?: () => Steps<BufferGeometry>;
  /** Shapes with the same key look the same, also on different robots. One of them is enough. */
  readonly key?: string;
  /** In the colour of the team. Apart from that, both teams have the same shape. */
  readonly painted?: boolean;
}

export const draws = (
  draw: () => BufferGeometry,
  { key, painted = false }: { readonly key?: string; readonly painted?: boolean },
): Draw => Object.assign(() => draw(), { painted, ...(key && { key }) });

export const drawsInSteps = (
  steps: () => Steps<BufferGeometry>,
  options: Parameters<typeof draws>[1] = {},
): Draw =>
  Object.assign(
    draws(() => allAtOnce(steps()), options),
    { steps },
  );

/**
 * Where a gear sits that turns while a part moves, such as the one on a motor. Its shape lies in the
 * xy plane around its centre.
 */
export interface Gearing {
  /** The part it is mounted in, and the place there. */
  readonly on: string;
  readonly at: Vec3;
  /** How it stands there. Without it: with its axis along z. */
  readonly seat?: Quat;
  /** The part that moves. */
  readonly by: string;
  /** The way along which that part slides, as seen from `on`. Without it the part swings around z. */
  readonly slide?: Vec3;
  /** Turn in radians while that part is at 0, and turns for each of its own, or for each metre. */
  readonly turn: number;
  readonly ratio: number;
}

/**
 * Something with a shape of its own because a hard crash can break it, or because it runs. What can
 * break has one shape that works and one that does not.
 */
export interface Fitting {
  readonly breaks?: Breakable;
  /** The part it is mounted in. Its shapes are in the frame of that part. */
  readonly on: string;
  readonly isBroken: boolean;
  /** Only a chain that is on its sprockets runs. */
  readonly run?: Run;
}

export interface Run {
  /** The wheel or the part that turns with it. */
  readonly by: string;
  /** Pairs of links that go round with one turn of that. */
  readonly pairs: number;
}

/** One shape per part, in the part's own frame, and one per wheel around its centre. */
export interface RobotLook<Shape = Draw> {
  readonly parts: Readonly<Record<string, Shape>>;
  readonly wheels: Readonly<Record<string, Shape>>;
  readonly gears: Readonly<Record<string, Shape>>;
  /** Says for each of the gears how it turns. */
  readonly gearing: Readonly<Record<string, Gearing>>;
  readonly fittings: Readonly<Record<string, Shape>>;
  /** Says for each of the fittings where it sits and when it is there. */
  readonly fitting: Readonly<Record<string, Fitting>>;
}

export type Fittings = Pick<RobotLook, 'fittings' | 'fitting'>;

/** Both shapes of something that can break. */
export const breakable = (
  breaks: Breakable,
  on: string,
  draw: (isBroken: boolean) => Draw,
  run?: Run,
): Fittings => {
  const states = [false, true].map((isBroken) => ({
    id: isBroken ? `${breaks} broken` : breaks,
    isBroken,
  }));
  return {
    fittings: Object.fromEntries(states.map(({ id, isBroken }) => [id, draw(isBroken)])),
    fitting: Object.fromEntries(
      states.map(({ id, isBroken }) => [
        id,
        { breaks, on, isBroken, ...(run && !isBroken && { run }) },
      ]),
    ),
  };
};

export const allFittings = (list: readonly Fittings[]): Fittings => ({
  fittings: Object.assign({}, ...list.map(({ fittings }) => fittings)),
  fitting: Object.assign({}, ...list.map(({ fitting }) => fitting)),
});

/** Says how to draw a robot. Detail may be added, but it stays close to the colliders. */
export type RobotBuilder = (robot: RobotDefinition, team: Team) => RobotLook;
