import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { quietButtons, type QuietButtons } from './quiet-buttons';

/** The clock of the page. */
let now = 0;
/** Pictures that the page has asked for. A slow computer draws them late. */
let pictures = new Map<number, () => void>();
let asked = 0;
let isVisible = true;
let window: EventTarget;
let page: EventTarget;
let buttons: QuietButtons;

beforeEach(() => {
  now = 0;
  pictures = new Map();
  isVisible = true;
  window = new EventTarget();
  page = Object.assign(new EventTarget(), { checkVisibility: () => isVisible });
  vi.stubGlobal('window', window);
  vi.stubGlobal('performance', { now: () => now });
  vi.stubGlobal('requestAnimationFrame', (draw: () => void) => {
    pictures.set(++asked, draw);
    return asked;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => pictures.delete(id));
  vi.stubGlobal('setTimeout', (run: () => void) => run());
  buttons = quietButtons(page as HTMLElement);
});
afterEach(() => vi.unstubAllGlobals());

/** Draws one picture of the page at this moment. */
function drawOne(at: number): void {
  now = at;
  const due = [...pictures.values()];
  pictures.clear();
  for (const picture of due) picture();
}

/** Draws until the page is on the screen at this moment. */
function draw(at: number): void {
  while (pictures.size > 0) drawOne(at);
}

/** Whether a press reaches the buttons. A busy page hears of it only when it has time. */
function reaches(key: ' ' | 'Enter', madeAt: number, heardAt = madeAt): boolean {
  now = heardAt;
  const event = Object.assign(new Event('keydown', { cancelable: true }), {
    key,
    code: key === ' ' ? 'Space' : key,
    repeat: false,
  });
  Object.defineProperty(event, 'timeStamp', { value: madeAt });
  page.dispatchEvent(event);
  return !event.defaultPrevented;
}

test.each([20, 300, 1200, 4000])(
  'a page that needs %i ms for its first picture takes no press from the match',
  (drawnAt) => {
    buttons.arm(1000);
    // Made while the old picture was still on the screen.
    for (let at = 0; at < drawnAt; at += 100) expect(reaches('Enter', at)).toBe(false);
    draw(drawnAt);
    expect(reaches(' ', drawnAt + 900)).toBe(false);
    expect(reaches(' ', drawnAt + 1900)).toBe(true);
  },
);

test('the second begins when the page is on the screen, and not when it is drawn first', () => {
  buttons.arm(1000);
  // Without a graphics card there are three pictures in a second, and the screen is behind them.
  for (const at of [350, 700, 1050]) drawOne(at);
  expect(reaches('Enter', 1390)).toBe(false);
  drawOne(1400);
  expect(reaches('Enter', 2300)).toBe(false);
  expect(reaches('Enter', 3300)).toBe(true);
});

test('a press from before the first picture does not count, however late the page hears of it', () => {
  buttons.arm(1000);
  draw(2500);
  expect(reaches('Enter', 2400, 9000)).toBe(false);
  expect(reaches('Enter', 2600, 9000)).toBe(false);
  expect(reaches('Enter', 9000)).toBe(true);
});

test('a page that appears twice counts from its last picture', () => {
  buttons.arm(1000);
  buttons.arm(1000);
  draw(800);
  expect(reaches('Enter', 1700)).toBe(false);
  expect(reaches('Enter', 2700)).toBe(true);
});

test('the second starts anew when somebody comes back to the window', () => {
  buttons.arm(1000);
  draw(0);
  now = 20_000;
  window.dispatchEvent(new Event('focus'));
  expect(reaches(' ', 20_500)).toBe(false);
  expect(reaches(' ', 21_500)).toBe(true);
});

test('a page that somebody asked for does not wait for its first picture', () => {
  buttons.ask();
  expect(reaches('Enter', 200)).toBe(false);
  expect(reaches('Enter', 300)).toBe(true);
});

test('a page that was asked for forgets the picture of the page before', () => {
  buttons.arm(1000);
  buttons.ask();
  draw(4000);
  expect(reaches('Enter', 4100)).toBe(true);
});

test('whoever has clicked on the page does not have to wait again', () => {
  buttons.arm(1000);
  draw(0);
  page.dispatchEvent(new Event('pointerdown'));
  now = 20_000;
  window.dispatchEvent(new Event('focus'));
  expect(reaches('Enter', 20_100)).toBe(true);
});

test('a page that is not shown does not care about the window', () => {
  isVisible = false;
  now = 20_000;
  window.dispatchEvent(new Event('focus'));
  expect(buttons.isOpen(20_000)).toBe(true);
});
