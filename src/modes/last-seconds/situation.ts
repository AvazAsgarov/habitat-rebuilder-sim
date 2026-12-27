/** A moment 30 seconds before the end in which one decision is the best. */
import type { PieceKind } from '../../spec/pieces';
import type { Place, Spot } from './field';
import type { Scene } from './scene';

/** How much of the match is left. */
export const SECONDS = 30;

/** What an automatic driver does, one after the other, to follow a decision. */
export type Job =
  /** Lifts this piece, by its number in the scene. */
  | { readonly take: number }
  /** Sets the piece in the hand down on this many others. */
  | { readonly put: PieceKind; readonly at: Spot; readonly on: number }
  /** Sets it down on the mat, right here. */
  | { readonly drop: true }
  /** Drives backwards until the robot stands here. */
  | { readonly backTo: Place }
  /** Builds a whole tree here, by the recipe of the robot. */
  | { readonly tree: Spot };

export interface Choice {
  readonly id: string;
  /** Says it in a few words. */
  readonly title: string;
  readonly plan: readonly Job[];
  /** By the rules, with 140 points for a tree. Missing where it was measured. */
  readonly points?: number;
}

export interface Situation {
  readonly id: string;
  readonly title: string;
  readonly scene: Scene;
  /** The best one first. Leaving everything as it is changes nothing and is not among them. */
  readonly choices: readonly [Choice, Choice, ...Choice[]];
  /**
   * Why the first one is the best, in one sentence. It counts like the choices: what each one brings,
   * against leaving everything as it is.
   */
  readonly why: string;
}
