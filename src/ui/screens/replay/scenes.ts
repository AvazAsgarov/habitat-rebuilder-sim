/** The list of all scenes: the three that moved the score most, then the others in their order. */
import type { Clip } from '../../../modes/clips';
import { clipPoints, clipWords } from '../../logic/clip-words';
import { replayKey } from '../../logic/key-names';
import { SIDE_NAMES } from '../../logic/team-words';
import { clockAt } from '../../logic/time-line';
import { el, onChange } from '../../parts/dom';
import { keycaps } from '../../parts/keycaps';
import type { ReplayActions, ReplayData } from '../../types';

export function createScenes(replay: () => ReplayActions) {
  let rows = new Map<Clip, HTMLElement>();
  const list = el('ol', { class: 'scroll' });
  const empty = el('p', { hidden: true }, 'Nothing yet.');
  const element = el(
    'section',
    { class: 'plate scenes', 'aria-label': 'What counted' },
    el(
      'header',
      {},
      el('h2', {}, 'What counted'),
      keycaps([replayKey('previous'), replayKey('next')]),
    ),
    list,
    empty,
  );
  const setClip = onChange((shown: Clip | null) => {
    for (const [clip, row] of rows) {
      if (clip === shown) row.setAttribute('aria-current', 'true');
      else row.removeAttribute('aria-current');
    }
    if (shown) rows.get(shown)?.scrollIntoView({ block: 'nearest' });
  });

  return {
    element,
    open(data: ReplayData) {
      const { clips, seconds, isDuel } = data;
      const rowFor = (clip: Clip): HTMLElement => {
        const { side, title } = clipWords(clip, data);
        const points = clipPoints(clip);
        const clock = clockAt(clip.time, seconds);
        const who = isDuel ? `${SIDE_NAMES[side]}: ` : '';
        // A small window shows no titles, and the edge of a row says whose it is by colour only.
        const all = `${who}${title}, ${points}, ${clock}`;
        const row = el(
          'button',
          { type: 'button', class: `scene scene-${clip.team}`, 'aria-label': all, title: all },
          el('strong', { class: clip.points < 0 ? false : 'is-gain' }, points),
          el('span', {}, title),
          el('time', {}, clock),
        );
        row.addEventListener('mousedown', (event) => event.preventDefault());
        row.addEventListener('click', () => replay().show(clip));
        return row;
      };
      rows = new Map(clips.map((clip) => [clip, rowFor(clip)]));
      list.replaceChildren(...[...rows.values()].map((row) => el('li', {}, row)));
      list.hidden = clips.length === 0;
      empty.hidden = clips.length > 0;
      setClip(null);
    },
    draw: setClip,
  };
}
