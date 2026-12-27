/** What the page says about a decision: the choices, what each one brings, and where the player is. */
import type { Explanation, Stars } from '../../modes';

export interface ChoiceLine {
  readonly title: string;
  readonly points: number;
  readonly isBest: boolean;
  /** The line of the player. */
  readonly isOwn: boolean;
}

/**
 * All choices from the best to the worst, with the player among them. Among equals the player comes
 * first: doing more than one thing can bring more than the best single choice.
 */
export function choiceLines({ choices }: Explanation, own: number): ChoiceLine[] {
  const best = choices[0]!.points;
  const lines = choices.map(({ title, points }): ChoiceLine => ({
    title,
    points,
    isBest: points === best,
    isOwn: false,
  }));
  const at = lines.findIndex(({ points }) => points <= own);
  const you = { title: 'You', points: own, isBest: false, isOwn: true };
  const place = at < 0 ? lines.length : at;
  return [...lines.slice(0, place), you, ...lines.slice(place)];
}

/** One headline for a run. */
export function headlineOf(stars: Stars, own: number): string {
  if (stars === 3) return 'The best decision';
  if (stars === 2) return 'Good, but there was a better one';
  return own > 0 ? 'Something else was worth more' : 'That did not pay';
}
