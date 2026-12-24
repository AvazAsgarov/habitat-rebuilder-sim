/** A robot's recipe for a tree, divided into the ways between nursery and containers. */
import type { ReadyPose, RobotDefinition, TreeStep } from '../../robots/types';
import type { PieceKind } from '../../spec/pieces';

export interface Take {
  readonly kind: PieceKind;
  readonly press: TreeStep['press'];
  readonly text: string;
}

/** Pieces that the robot takes one after the other and sets down together. */
export interface Trip {
  readonly takes: readonly Take[];
  readonly place: TreeStep;
  /** Whether the claw is closed before each take, and at last before the place. */
  readonly closed: readonly boolean[];
}

export function tripsOf({ recipe }: RobotDefinition): Trip[] {
  const trips: Trip[] = [];
  let takes: Take[] = [];
  let closed: boolean[] = [];
  let isClosed = false;
  for (const { over, press, text } of recipe) {
    closed.push(isClosed);
    if (press.filter((key) => key === 'grip').length % 2 === 1) isClosed = !isClosed;
    if (over === 'container') {
      trips.push({ takes, place: { over, press, text }, closed });
      [takes, closed] = [[], []];
    } else {
      takes.push({ kind: over, press, text });
    }
  }
  return trips;
}

/** With an open, empty hand every robot takes a single piece like this. */
export const takeOne = (kind: PieceKind): Take => ({
  kind,
  press: [kind === 'block' ? 'pickup-block' : 'pickup-cone', 'grip', 'carry'],
  text: `Take a loose ${kind}`,
});

/** The hand comes down on its target in the first ready position of a step. */
export const firstPose = (press: TreeStep['press']): ReadyPose =>
  press.find((key): key is ReadyPose => key !== 'grip')!;
