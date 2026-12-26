/** The card of the referee: points, rule and one sentence why. It looks like the card in the match. */
import type { Clip } from '../../../modes/clips';
import { clipPoints, clipWords } from '../../logic/clip-words';
import { SIDE_NAMES } from '../../logic/team-words';
import { el, onChange, reducedMotion } from '../../parts/dom';
import { linkFor } from '../../parts/penalty-card';
import type { ReplayData } from '../../types';

export function createRuling() {
  let data: ReplayData | null = null;
  const element = el('div', { class: 'ruling', role: 'status' });

  function cardFor(clip: Clip, replay: ReplayData): HTMLElement {
    const { isDuel } = replay;
    const { side, title, reason, lead } = clipWords(clip, replay);
    return el(
      'article',
      { class: isDuel ? `card card-${clip.team}` : 'card' },
      el(
        'div',
        { class: clip.points < 0 ? 'card-points' : 'card-points is-gain' },
        el('strong', {}, clipPoints(clip)),
        isDuel ? el('span', {}, SIDE_NAMES[side]) : null,
      ),
      el(
        'div',
        { class: 'card-words' },
        el('h3', {}, title),
        el('p', {}, reason),
        lead ? el('p', { class: 'card-lead' }, `${lead}.`) : null,
        clip.kind === 'penalty' ? linkFor({ ...clip, rule: clip.rule! }) : null,
      ),
    );
  }

  const draw = onChange((clip: Clip | null) => {
    element.replaceChildren(...(clip && data ? [cardFor(clip, data)] : []));
    if (!clip || reducedMotion()) return;
    element.firstElementChild!.animate(
      [{ transform: 'translateX(calc(-100% - 2rem))' }, { transform: 'none' }],
      { duration: 320, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    );
  });

  return {
    element,
    open(next: ReplayData) {
      data = next;
      draw(null);
    },
    draw,
  };
}
