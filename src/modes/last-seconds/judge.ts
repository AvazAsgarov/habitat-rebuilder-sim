/**
 * Counts what the last 30 seconds have changed, as if the match ended now, and shows what is at stake.
 * A piece in the hand costs its points from the first moment: there is no later trip on which it
 * could still pay. A piece that went to the other team costs as much as before. The referee takes
 * nothing for it, but nobody should learn here that it pays.
 */
import type { TeamScore } from '../../rules/types';
import type { PieceState, WorldState } from '../../sim/types';
import type { Team } from '../../spec/field';
import { RULES, type TreeValue } from '../../spec/rules';
import type { DrillJudge, DrillOutcome, DrillStatus, Mark } from '../drill';
import type { Moment, Scores } from '../types';
import { CostlyPieces } from './costly';
import type { Situation } from './situation';
import { stakeOf, stakesOf } from './stakes';

const UNFAIR = "Left on the other team's side: a real referee may send you out for that.";
const LOOSE = RULES['P-LOOSE'].points;

export class LastSecondsJudge implements DrillJudge {
  /** The clock ends this drill, and nothing else. */
  readonly outcome = null;
  private readonly costly: CostlyPieces;
  private readonly before: number;
  private marks: readonly Mark[];
  private news: Moment[] = [];
  /** The points won, once play has ended. */
  private final: number | null = null;

  constructor(
    private readonly situation: Situation,
    private readonly options: { readonly team: Team; readonly treeValue: TreeValue },
    start: WorldState,
    private scores: Scores,
  ) {
    this.costly = new CostlyPieces(options.team, start);
    this.before = this.total;
    this.marks = this.look();
  }

  update(state: WorldState, _events: unknown, scores: Scores): void {
    const change = this.costly.look(state);
    if (change) {
      const when = { time: state.time, since: change.since };
      this.news.push(...change.saved.map((piece) => this.newsOf('gain', piece, when)));
      this.news.push(...change.lost.map((piece) => this.newsOf('loss', piece, when)));
    }
    if (scores === this.scores) return;
    this.scores = scores;
    this.marks = this.look();
  }

  /** In a match a loose piece costs nothing as soon as it is picked up. Here it still costs the same. */
  tell(moments: readonly Moment[]): readonly Moment[] {
    const { news } = this;
    this.news = [];
    // What falls after the end is what the referee says it is.
    if (this.final !== null) return [...moments, ...news];
    const isOther = ({ kind, rule }: Moment): boolean => kind === 'penalty' || rule !== 'P-LOOSE';
    return [...moments.filter(isOther), ...news];
  }

  get status(): DrillStatus {
    const { final } = this;
    const isOver = final !== null;
    const { now, held } = this.costly;
    const costs = now.map((piece) => stakeOf(piece, held.includes(piece.id)));
    const marks = isOver ? [] : [...this.marks, ...costs];
    const value = final ?? this.total - this.before;
    return { task: isOver ? '' : taskOf(this.situation), done: 0, of: 0, value, marks };
  }

  finish(state: WorldState): DrillOutcome {
    return this.end(state, this.total - this.before);
  }

  settle(state: WorldState, scores: Scores): DrillOutcome {
    // By now the referee has counted the loose pieces and what was in the hand.
    const { total } = scores[this.options.team]!;
    const over = this.costly.broughtOver(state).length * LOOSE;
    return this.end(state, total + over - this.before);
  }

  private end(state: WorldState, value: number): DrillOutcome {
    this.final = value;
    return this.costly.broughtOver(state).length === 0
      ? { value, because: this.situation.why }
      : { value, because: UNFAIR, mostStars: 2 };
  }

  private get total(): number {
    const { total, items } = this.score;
    const counted = items.filter(isLoose).length;
    return total + (this.costly.now.length - counted) * LOOSE;
  }

  private get score(): TeamScore {
    return this.scores[this.options.team]!;
  }

  private look(): readonly Mark[] {
    const { score } = this;
    const others = score.items.filter((item) => !isLoose(item));
    return stakesOf({ ...score, items: others }, this.options.treeValue);
  }

  private newsOf(
    kind: 'gain' | 'loss',
    { id, position }: PieceState,
    when: Pick<Moment, 'time' | 'since'>,
  ): Moment {
    const points = kind === 'gain' ? -LOOSE : LOOSE;
    const { team } = this.options;
    return { kind, team, points, rule: 'P-LOOSE', at: position, pieces: [id], ...when };
  }
}

/** Nobody gives away what to do. But that there is something to decide has to stand there. */
export const taskOf = ({ title }: Pick<Situation, 'title'>): string =>
  `${title}${title.endsWith('?') ? '' : '.'} Decide what brings most.`;

const isLoose = ({ rule }: TeamScore['items'][number]): boolean => rule === 'P-LOOSE';
