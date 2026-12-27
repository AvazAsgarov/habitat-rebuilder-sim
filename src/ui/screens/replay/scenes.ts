/** The list of all scenes, in the order of the match. */
import type { Clip } from '../../../modes/clips';
import { TEAMS, type Team } from '../../../spec/field';
import { clipPoints, clipWords } from '../../logic/clip-words';
import { replayKey } from '../../logic/key-names';
import { SIDE_NAMES, withName } from '../../logic/team-words';
import { clockAt } from '../../logic/time-line';
import { el, onChange } from '../../parts/dom';
import { keycaps } from '../../parts/keycaps';
import type { ReplayActions, ReplayData } from '../../types';

export function createScenes(replay: () => ReplayActions) {
  let rows = new Map<Clip, HTMLElement>();
  const list = el('ol', { class: 'scroll' });
  const empty = el('p', { hidden: true }, 'Nothing yet.');
  // Two friends: each can look at their own scenes. The arrow keys stay with the scenes, so these are
  // buttons that take no focus from a click.
  const filters = [null, ...TEAMS].map((team) => {
    const button = el(
      'button',
      { type: 'button', class: 'filter', 'data-owner': team ?? '' },
      team ? SIDE_NAMES[team] : 'Both',
    );
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', () => replay().only(team));
    return { team, button };
  });
  const filter = el(
    'div',
    { class: 'filters', role: 'group', 'aria-label': 'Whose scenes' },
    ...filters.map(({ button }) => button),
  );
  const element = el(
    'section',
    { class: 'plate scenes', 'aria-label': 'What counted' },
    el(
      'header',
      {},
      el('h2', {}, 'What counted'),
      keycaps([replayKey('previous'), replayKey('next')]),
    ),
    filter,
    list,
    empty,
  );
  const setOnly = onChange((only: Team | null) => {
    for (const { team, button } of filters) {
      button.setAttribute('aria-pressed', String(team === only));
    }
    for (const [clip, row] of rows) row.parentElement!.hidden = only !== null && clip.team !== only;
    showEmpty();
  });
  const showEmpty = (): void => {
    const isEmpty = [...list.children].every((item) => (item as HTMLElement).hidden);
    list.hidden = isEmpty;
    empty.hidden = !isEmpty;
  };
  const setClip = onChange((shown: Clip | null) => {
    for (const [clip, row] of rows) {
      if (clip === shown) row.setAttribute('aria-current', 'true');
      else row.removeAttribute('aria-current');
    }
    if (shown) rows.get(shown)?.scrollIntoView({ block: 'nearest' });
  });

  return {
    element,
    open(data: ReplayData, rival: string | null) {
      const { clips, seconds, isDuel, isFriends } = data;
      const rowFor = (clip: Clip): HTMLElement => {
        const { side, title: words } = clipWords(clip, data);
        const title = withName(words, rival);
        const points = clipPoints(clip);
        const clock = clockAt(clip.time, seconds);
        const who = isDuel ? withName(SIDE_NAMES[side], rival) : null;
        const all = `${who ? `${who}: ` : ''}${title}, ${points}, ${clock}`;
        const row = el(
          'button',
          { type: 'button', class: `scene scene-${clip.team}`, 'aria-label': all, title: all },
          el('strong', { class: clip.points < 0 ? false : 'is-gain' }, points),
          // The colour of the edge alone would not say it to everybody.
          el(
            'span',
            {},
            who ? el('b', { class: 'scene-side' }, who) : null,
            el('span', { class: 'scene-title' }, title),
          ),
          el('time', {}, clock),
        );
        row.addEventListener('mousedown', (event) => event.preventDefault());
        row.addEventListener('click', () => replay().show(clip));
        return row;
      };
      rows = new Map(clips.map((clip) => [clip, rowFor(clip)]));
      list.replaceChildren(...[...rows.values()].map((row) => el('li', {}, row)));
      showEmpty();
      filter.hidden = !isFriends || !isDuel;
      setClip(null);
      setOnly(null);
    },
    draw(clip: Clip | null, only: Team | null) {
      setOnly(only);
      setClip(clip);
    },
  };
}
