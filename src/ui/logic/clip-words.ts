/** What a replay says about a scene: one title, and one short sentence why. */
import type { Clip } from '../../modes/clips';
import type { SessionStatus } from '../../modes/types';
import type { Team } from '../../spec/field';
import { RULES } from '../../spec/rules';
import { formatChange } from './format';
import { gainReason, leadTitle, lossTitle, reasonFor, type Side } from './team-words';

export interface ClipWords {
  readonly side: Side;
  /** With the number of pieces when several count together. */
  readonly title: string;
  readonly reason: string;
  /** A new leader is news too, whatever else the scene is about. */
  readonly lead: string | null;
}

/** The rules speak about the end of a match. Here the tree was finished or fell just now. */
const BUILT = 'Two blocks and a cone stand in one stack.';
const STANDING = 'Only a tree that stands at the end counts.';

export function clipWords(clip: Clip, player: Team): ClipWords {
  const sideOf = (team: Team): Side => (team === player ? 'you' : 'bot');
  const side = sideOf(clip.team);
  const { kind, rule } = clip;
  if (kind === 'lead') {
    const reason = rule ? gainReason(rule) : `${side === 'you' ? 'The bot' : 'You'} lost points.`;
    return { side, title: leadTitle(side), reason, lead: null };
  }
  return {
    side,
    title: titleOf(clip, side),
    reason: kind === 'tree' ? BUILT : kind === 'fall' ? STANDING : reasonFor(rule!, side),
    lead: clip.leader ? leadTitle(sideOf(clip.leader)) : null,
  };
}

/** A team that went ahead without points of its own is first, and that is all. */
export const clipPoints = ({ points }: Pick<Clip, 'points'>): string =>
  points === 0 ? '1st' : formatChange(points);

/** The picture before the decision may be this much older, in seconds. */
const PICTURE = 0.02;
/** Forgives rounding when times are compared. */
const SMALL = 1e-6;

/**
 * The score at the moment of a picture. The display of a match is a little late, but beside a card
 * with "+140" nobody understands a score that has not moved.
 */
export function totalAt({ scores, elapsed }: ScoresThen, team: Team, clip: Clip | null): number {
  const total = scores[team]?.total ?? 0;
  if (clip?.team !== team) return total;
  const isLate = elapsed > clip.time - PICTURE && elapsed < clip.told - SMALL;
  return isLate ? total + clip.points : total;
}
type ScoresThen = Pick<SessionStatus, 'scores' | 'elapsed'>;

function titleOf({ kind, rule, count }: Clip, side: Side): string {
  if (kind === 'fall') return lossTitle('S-TREE', side)!;
  const { title } = RULES[rule!];
  return count > 1 ? `${count} \u00d7 ${title}` : title;
}
