import { version } from '../package.json';
import { Game } from './app/game';
import { hasNoKeyboard, showPhonePage } from './ui/screens/phone';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const root = document.querySelector<HTMLElement>('#ui')!;

const play = (): void => {
  // The file of the 3D view travels while the menu is being built: that takes an old computer a
  // second. The stage asks for the same file, and tells the player when it does not come.
  import('./render').catch(() => {});
  // Vite asks for a file one moment later, so the menu has to be later, too.
  queueMicrotask(() => new Game(canvas, root, version));
};

if (hasNoKeyboard()) showPhonePage(root, play);
else play();
