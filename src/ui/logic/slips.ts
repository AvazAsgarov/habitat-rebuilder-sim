/**
 * A hand that comes up empty is the first mistake of everybody, and nobody sees at once what went
 * wrong. For a moment the display says it, before it leads on.
 */
import type { AssistLevel } from '../../control/types';
import type { RobotStatus } from '../../modes/types';
import { mouthRadius } from '../../robots/placing';
import type { RobotDefinition } from '../../robots/types';
import { pieceHeight, type PieceKind } from '../../spec/pieces';
import { isLow, liftHand, say, type GoalLine } from './move';

/** Seconds of the match for which it stands: enough to read it once. */
export const SLIP_SECONDS = 2.5;
/** A piece rattles in the hand. Only what lasts for this many seconds is a slip. */
const LASTS = 0.25;

export class SlipWatch {
  /** What it wanted while it was open. Once it is shut, the next move is about something else. */
  private wanted: PieceKind | undefined;
  /** Where the hand was when it closed, in metres above the mat. */
  private closedAt = 0;
  private wasClosed = false;
  private hasHeld = false;
  private shutSince: number | null = null;
  /** Down on the floor it has missed. When it is open again, it has to go up before anything else. */
  private isDown = false;
  private shown: { readonly line: GoalLine; readonly until: number } | null = null;

  constructor(
    private readonly robot: RobotDefinition,
    private readonly level: AssistLevel,
  ) {}

  /** `takes`: around such a piece the hand closes in this move. `time`: of the match, in seconds. */
  see(robot: RobotStatus, takes: PieceKind | undefined, time: number): GoalLine | null {
    const { gripClosed, isHandShut, carrying, toolPoint } = robot;
    if (gripClosed && !this.wasClosed) {
      [this.closedAt, this.hasHeld] = [toolPoint[1], false];
      this.shown = null;
    }
    this.wasClosed = gripClosed;
    if (!gripClosed) this.wanted = takes;
    this.hasHeld ||= gripClosed && carrying > 0;
    if (!isHandShut) this.shutSince = null;
    else if (this.shutSince === null) this.shutSince = time;
    else if (this.shutSince !== Infinity && time - this.shutSince >= LASTS) {
      const kind = this.hasHeld ? takes : this.wanted;
      if (kind) this.shown = { line: this.lineFor(kind), until: time + SLIP_SECONDS };
      // It says so only once.
      this.shutSince = Infinity;
    }
    if (this.shown && (time >= this.shown.until || carrying > 0)) this.shown = null;
    if (isHandShut) this.isDown = true;
    this.isDown &&= isLow(robot) && (isHandShut || !gripClosed);
    if (this.shown) return this.shown.line;
    return this.isDown && !gripClosed && takes ? liftHand(this.level) : null;
  }

  private lineFor(kind: PieceKind): GoalLine {
    if (this.hasHeld) return say('It fell out of the hand.');
    if (this.closedAt > pieceHeight(kind)) {
      return say('Too high. Go down before you close the hand.');
    }
    if (this.level === 'hard') return say(`Missed. The hand must be right above the ${kind}.`);
    const place = mouthRadius(this.robot) > 0 ? 'around' : 'on';
    return say(`Missed. Put the ring ${place} the ${kind}.`);
  }
}
