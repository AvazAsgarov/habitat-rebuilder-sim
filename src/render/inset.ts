/**
 * The small picture of the hand. From the place of the driver the robot stands before its container
 * exactly while it sets something down. The large picture stays as it is, and this one opens below.
 */
import { PerspectiveCamera } from 'three';
import type { Team } from '../spec/field';
import { ContainerRig, nearestOwn, type Subject } from './cameras';
import { smoothstep } from './follow';
import { aimAt } from './lens';
import type { Edges } from './types';

/** Metres from the hand to the middle of an own container, seen from above. */
const OPENS = 0.3;
/** Further away than it opens, or the picture would come and go. */
const CLOSES = 0.42;
/** Seconds until it is open. */
const SECONDS = 0.25;
/** Height as a share of the whole picture, most width as a share of it, and width by height. */
const SIZE = { share: 0.35, most: 0.62, aspect: 4 / 3 } as const;
/** Distance to the edge as a share of the height. */
const GAP = 0.018;
/** Width of its frame in CSS pixels. */
export const FRAME = 3;

/** A place in the picture in CSS pixels, from its lower left corner. */
export interface Box {
  readonly left: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

export class Inset {
  readonly camera = new PerspectiveCamera(45, SIZE.aspect, 0.05, 45);
  private rig = new ContainerRig();
  private isWanted = false;
  /** From 0, closed, to 1. */
  private open = 0;

  constructor(private readonly isCalm: () => boolean) {}

  /** `isAllowed`: somebody drives and looks from the place of the driver. */
  update(subject: Subject, isAllowed: boolean, dt: number): void {
    const far = nearestOwn(subject.team, subject.tool);
    this.isWanted = isAllowed && far < (this.isWanted ? CLOSES : OPENS);
    const step = this.isCalm() ? 1 : dt / SECONDS;
    this.open = this.isWanted ? Math.min(1, this.open + step) : Math.max(0, this.open - step);
    if (this.open > 0) aimAt(this.camera, this.rig.update(subject, dt), SIZE.aspect);
    // The next time it starts at the place where the hand is then.
    else this.rig = new ContainerRig();
  }

  close(): void {
    this.isWanted = false;
    this.open = 0;
  }

  /** The share of its height that is there. It opens from its lower edge. */
  get opened(): number {
    return smoothstep(0, 1, this.open);
  }
}

/** In the lower corner on the side of the team, over what the match display covers there. */
export function boxOf(team: Team, width: number, height: number, edges: Edges): Box {
  const tall = Math.min(SIZE.share * height, (SIZE.most * width) / SIZE.aspect);
  const [w, h] = [Math.round(tall * SIZE.aspect), Math.round(tall)];
  const gap = Math.round(GAP * height);
  const left = Math.round(edges.left * width) + gap;
  const right = Math.round((1 - edges.right) * width) - gap - w;
  return {
    left: team === 'blue' ? left : right,
    bottom: Math.round(edges.bottom * height) + gap,
    width: w,
    height: h,
  };
}
