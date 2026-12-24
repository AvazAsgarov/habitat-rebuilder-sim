/**
 * Finds moments of a match by what happens in it, not by the clock. When a robot gets better, its
 * match goes differently; a film then still finds the first cone and the first tree.
 */
import type { Action } from '../../../src/control/types';
import { headingOf, type Vec3 } from '../../../src/shared/math';
import { MATCH_SECONDS, type RuleId } from '../../../src/spec/rules';
import { BUMPER, type Team } from '../../../src/spec/field';
import { Play, type Game } from './play';

/** Where a robot was. */
export interface Seen {
  readonly time: number;
  readonly robot: Vec3;
  readonly heading: number;
  /** Where the hand grips. */
  readonly tool: Vec3;
}

export interface Cue {
  /** The blue robot's driver presses this key, or this rule brings or costs points. */
  readonly key?: Action;
  readonly rule?: RuleId;
  /** The middle of the robot is over the middle of the bumper. */
  readonly place?: 'bumper';
  /** Everything lies still after the match, and the result comes. */
  readonly moment?: 'end';
  readonly team?: Team;
  /** The first time (1), the second time and so on, or the last time (-1). */
  readonly nth?: number;
  /** The film begins this many seconds later, or earlier when it is negative. */
  readonly plus?: number;
}

export function seenIn(play: Play, team: Team = 'blue'): Seen {
  const { time, robots } = play.look();
  const robot = robots.find((candidate) => candidate.team === team)!;
  const { position, rotation, toolPoint } = robot;
  return { time, robot: position, heading: headingOf(rotation), tool: toolPoint };
}

interface Entry extends Required<Pick<Cue, 'team'>> {
  readonly what: string;
  readonly seen: Seen;
  /** By how many points the blue robot was in front just before. */
  readonly ahead: number;
}

/** Seconds for a first tree. With the menu before it and a look at the tree, the film stays under 75. */
const QUICK = 67;

/** Plays a match ahead of the film and writes down what happens. */
export class Rehearsal {
  private readonly entries: Entry[] = [];
  /** On which side of the bumper each robot was. */
  private readonly behind = new Map<Team, boolean>();
  private ahead = 0;

  private constructor(private readonly play: Play) {}

  static async of(game: Game): Promise<Rehearsal> {
    return new Rehearsal(await Play.start(game));
  }

  /** The moment itself, without `plus`. */
  find({ key, rule, place, moment, team = 'blue', nth = 1 }: Cue): Seen {
    const what = key ?? rule ?? place ?? moment;
    for (;;) {
      const found = this.entries.filter((entry) => entry.what === what && entry.team === team);
      // Free practice has no end, but a film has.
      const isOver = this.play.isOver || this.play.look().time > MATCH_SECONDS + 10;
      if (nth > 0 || isOver) {
        const entry = found.at(nth > 0 ? nth - 1 : nth);
        if (entry) return entry.seen;
      }
      if (isOver) throw new Error(`In this match there is no ${what} number ${nth}`);
      this.advance();
    }
  }

  /** Does this match tell what the film wants to tell? */
  brings(wish: Game['seek']): boolean {
    if (wish === 'late win') return (this.wonAt() ?? 0) > MATCH_SECONDS - 14;
    while (this.play.look().time < QUICK) this.advance();
    return this.entries.some(({ what }) => what === 'S-TREE');
  }

  /** Plays to the end. When the blue robot was not ahead and its last tree won the match. */
  private wonAt(): number | null {
    while (!this.play.isOver) this.advance();
    const last = this.entries
      .filter(({ what, team }) => what === 'S-TREE' && team === 'blue')
      .at(-1);
    return last && last.ahead <= 0 && this.ahead > 0 ? last.seen.time : null;
  }

  private advance(): void {
    const { moments, events, status, result } = this.play.step();
    const { ahead } = this;
    this.ahead = (status.scores.blue?.total ?? 0) - (status.scores.red?.total ?? 0);
    const note = (what: string, team: Team): void => {
      this.entries.push({ what, team, ahead, seen: seenIn(this.play, team) });
    };
    for (const key of this.play.keys.pressed) note(key, 'blue');
    for (const { rule, team } of events) note(rule, team);
    for (const { team, position } of this.play.look().robots) {
      const isBehind = position[2] < BUMPER.centerZ;
      if (isBehind !== (this.behind.get(team) ?? false)) note('bumper', team);
      this.behind.set(team, isBehind);
    }
    for (const { rule, team, kind } of moments) if (rule && kind === 'gain') note(rule, team);
    if (result) note('end', 'blue');
  }
}

/** A place seen from a moment: metres ahead of the hand, above the floor and to the robot's right. */
export function beside({ tool, heading }: Seen, [ahead, up, right]: Vec3): Vec3 {
  const [cos, sin] = [Math.cos(heading), Math.sin(heading)];
  return [tool[0] + cos * ahead + sin * right, up, tool[2] - sin * ahead + cos * right];
}
