/** The time line: a tape measure for the whole recording, with a flag for every scene. */
import type { Clip } from '../../../modes/clips';
import type { Team } from '../../../spec/field';
import { clipWords } from '../../logic/clip-words';
import { clockAt, flagHeight, marksOf, shareOf } from '../../logic/time-line';
import { el, onChange, svg } from '../../parts/dom';
import type { ReplayActions, ReplayData } from '../../types';

const percent = (share: number): string => `${(share * 100).toFixed(3)}%`;

export function createTimeLine(replay: () => ReplayActions) {
  let data: ReplayData | null = null;
  let flags = new Map<Clip, HTMLElement>();
  const scale = el('div', { class: 'reel-scale', 'aria-hidden': 'true' });
  const flagLine = el('div', { 'aria-hidden': 'true' });
  const head = el('i', { class: 'reel-head' });
  const slider = el('input', { type: 'range', step: 'any', 'aria-label': 'Time' });
  slider.addEventListener('input', () => replay().seek(slider.valueAsNumber));
  const setClock = onChange((text: string) => slider.setAttribute('aria-valuetext', text));
  const setClip = onChange((clip: Clip | null) => {
    for (const [one, flag] of flags) flag.classList.toggle('is-shown', one === clip);
  });

  /** For the mouse only: with the keyboard the list leads to every scene. */
  function flagFor(clip: Clip, player: Team): HTMLElement {
    const flag = el('button', {
      type: 'button',
      tabindex: -1,
      class: `reel-flag reel-flag-${clip.team}`,
      style: `left: ${percent(shareOf(clip.time, data!))}; height: ${flagHeight(clip.points)}rem`,
      title: clipWords(clip, player).title,
    });
    flag.addEventListener('mousedown', (event) => event.preventDefault());
    flag.addEventListener('click', () => replay().show(clip));
    return flag;
  }

  return {
    element: el('div', { class: 'reel' }, scale, slider, flagLine, head),
    open(next: ReplayData) {
      data = next;
      const marks = marksOf(next, next.seconds);
      const lines = marks.map(({ at, label }) => `M${(at * 1000).toFixed(1)} 0V${label ? 5 : 3}`);
      scale.replaceChildren(
        svg(
          `<svg viewBox="0 0 1000 10" preserveAspectRatio="none"><path d="${lines.join('')}"/></svg>`,
        ),
        ...marks.flatMap(({ at, label }) =>
          label ? el('b', { style: `left: ${percent(at)}` }, label) : [],
        ),
      );
      flags = new Map(next.clips.map((clip) => [clip, flagFor(clip, next.team)]));
      flagLine.replaceChildren(...flags.values());
      slider.min = String(next.start);
      slider.max = String(next.end);
      setClip(null);
    },
    draw(time: number, clip: Clip | null) {
      if (!data) return;
      head.style.left = percent(shareOf(time, data));
      slider.value = String(time);
      setClock(clockAt(time, data.seconds));
      setClip(clip);
    },
  };
}
