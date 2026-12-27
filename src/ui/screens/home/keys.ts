/** The keys of the home screen: Escape goes back, Enter goes on, and the arrows choose a robot. */
import type { createDrawer } from './drawer';
import type { createFront } from './front';
import type { createStage } from './stage';

interface Parts {
  readonly front: ReturnType<typeof createFront>;
  readonly drawer: ReturnType<typeof createDrawer>;
  readonly stage: ReturnType<typeof createStage>;
}

/** Pages on which the arrows change no robot. */
const WITHOUT_STAGE = ['path', 'two', 'check', 'tournament', 'lab'];

/** `home`: the whole screen, which says in `data-page` what is open. */
export function listenToKeys(home: HTMLElement, { front, drawer, stage }: Parts): void {
  window.addEventListener('keydown', (event) => {
    if (home.hidden || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape') drawer.close();
    // After a drag on the picture nothing has the focus, after a click on a robot its name has it.
    // Enter still means the next step.
    const focused = document.activeElement;
    const isIdle =
      focused === document.body ||
      (focused instanceof HTMLInputElement && stage.element.contains(focused));
    if (
      event.key === 'Enter' &&
      isIdle &&
      !front.element.hidden &&
      !event.defaultPrevented &&
      !event.repeat
    )
      front.goOn();
    const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (by === 0 || event.defaultPrevented || WITHOUT_STAGE.includes(home.dataset.page!)) return;
    const { target } = event;
    // These have their own use for the arrows. Other buttons do not, whichever has the focus.
    const taken =
      target instanceof Element && target.closest('input, select, [tabindex="0"], .ask-once');
    if (taken && !stage.element.contains(taken)) return;
    event.preventDefault();
    stage.step(by);
  });
}
