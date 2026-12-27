/** What to read or try while the match waits, each on a page of its own. */
import { allowsRewind } from '../../../modes';
import type { ModeDefinition } from '../../../modes/types';
import type { Settings } from '../../../progress/types';
import { robotOf } from '../../logic/catalogue';
import { duelRules } from '../../parts/duel-rules';
import { el } from '../../parts/dom';
import { createKeyCheck } from '../../parts/key-check';
import { keyOverview } from '../../parts/keycaps';
import { treeRecipe } from '../../parts/recipe';
import { tabs } from '../../parts/tabs';
import { twoKeys, twoRecipes } from '../../parts/two-help';
import type { UiData } from '../../types';

/** The pages that do not fit every match: two robots, and two people at the keyboard. */
const DUEL_PAGE = 2;
const CHECK_PAGE = 3;

export interface PauseHelp {
  readonly element: HTMLElement;
  show(mode: ModeDefinition | null): void;
  /** A check that nobody finished must not listen to the keys behind the next pause. */
  leaveCheck(): void;
}

/** `settings`: as they are now, with who plays in `crew`. `onChecked`: the two know their keys. */
export function createHelp(
  { robots }: Pick<UiData, 'robots'>,
  settings: () => Settings,
  change: (part: Partial<Settings>) => void,
  onChecked: () => void,
): PauseHelp {
  let mode: ModeDefinition | null = null;
  const keys = el('div', { class: 'scroll' });
  const recipe = el('div', { class: 'scroll' });
  const keyCheck = createKeyCheck('pause', robots, change, () => {
    draw();
    pages.open(0);
    onChecked();
  });
  const pages = tabs(
    'pause',
    [
      { title: 'Keys', content: keys },
      { title: 'How to build a tree', content: recipe },
      { title: 'Two robots', content: el('div', { class: 'scroll' }, duelRules()) },
      { title: 'Keyboard check', content: el('div', { class: 'scroll' }, keyCheck.element) },
    ],
    (index) => index === CHECK_PAGE && keyCheck.start(settings(), 'Done'),
  );

  const areTwo = (): boolean => mode?.opponent === 'friend' || settings().crew;
  function draw(): void {
    const now = settings();
    const robot = robotOf({ robots }, now.robotId);
    const canRewind = mode !== null && allowsRewind(mode);
    keys.replaceChildren(
      areTwo() ? twoKeys(now, robots, canRewind) : keyOverview(robot, now.level, mode),
    );
    recipe.replaceChildren(areTwo() ? twoRecipes(now, robots) : treeRecipe(robot, now.level));
  }

  return {
    element: pages.element,
    show(next) {
      mode = next;
      pages.offer(DUEL_PAGE, mode?.opponent !== undefined && !mode.drill);
      pages.offer(CHECK_PAGE, areTwo());
      draw();
    },
    leaveCheck() {
      if (keyCheck.element.offsetParent !== null) pages.open(0);
    },
  };
}
