import { version } from '../package.json';
import { Game } from './app/game';
import { hasNoKeyboard, showPhonePage } from './ui/screens/phone';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const root = document.querySelector<HTMLElement>('#ui')!;

const play = (): unknown => new Game(canvas, root, version);

if (hasNoKeyboard()) showPhonePage(root, play);
else play();
