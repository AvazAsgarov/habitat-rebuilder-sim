/** What a replay says about a scene: one title, and one short sentence why. */
import type { Clip } from '../../modes/clips';
import { wordsFor } from '../../spec/rules';
import { formatChange } from './format';
import {
  gainReason,
  gift,
  leadTitle,
  lossTitle,
  reasonFor,
  sideOf,
  type Whose,
  type Sides,
} from './team-words';

export interface ClipWords {
  readonly side: Whose;
  /** With the number of pieces when several count together. */
  readonly title: string;
  readonly reason: string;
  /** A new leader is news too, whatever else the scene is about. */
  readonly lead: string | null;
}

/** The rules speak about the end of a match. Here the tree was finished or fell just now. */
const BUILT = 'Two blocks and a cone stand in one stack.';
const STANDING = 'Only a tree that stands at the end counts.';

export function clipWords(clip: Clip, sides: Sides): ClipWords {
  const side = sideOf(clip.team, sides);
  const { kind, rule, count, onBumper, inLane } = clip;
  if (kind === 'lead') {
    const reason = rule ? gainReason(rule) : gift(side);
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
          : reasonFor(rule!, side, count, { onBumper, inLane }),
    lead: clip.leader ? leadTitle(sideOf(clip.leader, sides)) : null,
  };
}

/** A team that went ahead without points of its own is first, and that is all. */
export const clipPoints = ({ points }: Pick<Clip, 'points'>): string =>
  points === 0 ? '1st' : formatChange(points);

function titleOf({ kind, rule, count, onBumper, inLane }: Clip, side: Whose): string {
  if (kind === 'fall') return lossTitle('S-TREE', side)!;
  const { title } = wordsFor({ rule: rule!, onBumper, inLane });
  return count > 1 ? `${count} \u00d7 ${title}` : title;
}
