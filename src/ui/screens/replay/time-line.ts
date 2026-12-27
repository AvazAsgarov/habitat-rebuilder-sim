/** The time line: a tape measure for the whole recording, with a flag for every scene. */
import type { Clip } from '../../../modes/clips';
import { clipWords } from '../../logic/clip-words';
import { clockAt, flagHeight, shareOf } from '../../logic/time-line';
import { button, withoutFocus } from '../../parts/button';
import { el, onChange } from '../../parts/dom';
import { createReelScale, percent } from '../../parts/reel-scale';
import type { ReplayActions, ReplayData } from '../../types';

export function createTimeLine(replay: () => ReplayActions) {
  let data: ReplayData | null = null;
  let flags = new Map<Clip, HTMLElement>();
  const scale = createReelScale();
  const flagLine = el('div', { 'aria-hidden': 'true' });
  const head = el('i', { class: 'reel-head' });
  const slider = el('input', { type: 'range', step: 'any', 'aria-label': 'Time' });
  slider.addEventListener('input', () => replay().seek(slider.valueAsNumber));
  const setClock = onChange((text: string) => slider.setAttribute('aria-valuetext', text));
  const setClip = onChange((clip: Clip | null) => {
    for (const [one, flag] of flags) flag.classList.toggle('is-shown', one === clip);
  });

  /** For the mouse only: with the keyboard the list leads to every scene. */
  function flagFor(clip: Clip, data: ReplayData): HTMLElement {
    const look = {
      tabindex: -1,
      class: `reel-flag reel-flag-${clip.team}`,
      style: `left: ${percent(shareOf(clip.time, data))}; height: ${flagHeight(clip.points)}rem`,
      title: clipWords(clip, data).title,
    };
    return withoutFocus(button(look, () => replay().show(clip)));
  }

  return {
    element: el('div', { class: 'reel' }, scale.element, slider, flagLine, head),
    open(next: ReplayData) {
      data = next;
      scale.draw(next, next.seconds);
      flags = new Map(next.clips.map((clip) => [clip, flagFor(clip, next)]));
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
