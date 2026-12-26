/** What a replay says about a scene: one title, and one short sentence why. */
import type { Clip } from '../../modes/clips';
import type { Team } from '../../spec/field';
import { wordsFor } from '../../spec/rules';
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
  const { kind, rule, count, onBumper } = clip;
  if (kind === 'lead') {
    const reason = rule ? gainReason(rule) : `${side === 'you' ? 'The bot' : 'You'} lost points.`;
    return { side, title: leadTitle(side), reason, lead: null };
  }
  return {
    side,
    title: titleOf(clip, side),
    reason:
      kind === 'tree'
        ? BUILT
        : kind === 'fall'
          ? STANDING
          : reasonFor(rule!, side, count, onBumper),
    lead: clip.leader ? leadTitle(sideOf(clip.leader)) : null,
  };
}

/** A team that went ahead without points of its own is first, and that is all. */
export const clipPoints = ({ points }: Pick<Clip, 'points'>): string =>
  points === 0 ? '1st' : formatChange(points);

function titleOf({ kind, rule, count, onBumper }: Clip, side: Side): string {
  if (kind === 'fall') return lossTitle('S-TREE', side)!;
  const { title } = wordsFor({ rule: rule!, onBumper });
  return count > 1 ? `${count} \u00d7 ${title}` : title;
}
