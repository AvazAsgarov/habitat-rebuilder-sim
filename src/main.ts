import { version } from '../package.json';
import { Game } from './app/game';
import { hasNoKeyboard, showPhonePage } from './ui/screens/phone';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const root = document.querySelector<HTMLElement>('#ui')!;

function play(): void {
  try {
    new Game(canvas, root, version);
  } catch (error) {
    // Without WebGL there is no game; the page still has to say why.
    console.error(error);
    root.innerHTML = `<main class="start-failed" role="alert">
    <h1>The 3D view could not start</h1>
    <p>This simulator needs WebGL 2. Update your browser, then turn on "hardware acceleration" in its settings and reload this page. If that does not help, try another browser: one of them may draw without a graphics card.</p>
  </main>`;
  }
}

if (hasNoKeyboard()) showPhonePage(root, play);
else play();
