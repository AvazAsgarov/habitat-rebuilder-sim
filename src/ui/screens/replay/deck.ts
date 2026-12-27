/** The buttons of the replay. Every one shows the key that does the same. */
import { REPLAY_SPEEDS, type ReplaySpeed } from '../../../control';
import type { ReplayCamera } from '../../../render/types';
import { pageKey, replayKey, SPEED_LABELS, SPEED_NAMES, speedKey } from '../../logic/key-names';
import { el, onChange } from '../../parts/dom';
import { keycaps } from '../../parts/keycaps';
import { CAMERA_NAMES } from '../../parts/settings';
import type { ReplayState, UiActions } from '../../types';

interface DeckButton {
  /** Said by a screen reader, and shown beside the mouse. */
  readonly name: string;
  readonly kind?: 'play' | 'step' | 'speed' | 'camera';
  /** What stands on it, beside its key. */
  readonly label: string | Node;
  readonly key: string;
  readonly act: () => void;
}

function deckButton({ name, kind, label, key, act }: DeckButton): HTMLButtonElement {
  const button = el(
    'button',
    {
      type: 'button',
      class: kind ? `deck-button deck-${kind}` : 'deck-button',
      'aria-label': name,
      title: name,
    },
    label,
    keycaps([key]),
  );
  // The mouse must not take the focus along, or the next Space would press this button again.
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', act);
  return button;
}

/** What stands on a button can change, and then a screen reader has to say the new words. */
function rename(button: HTMLButtonElement, name: string): void {
  button.setAttribute('aria-label', name);
  button.title = name;
}

const NAMES: Record<ReplayCamera, string> = { ...CAMERA_NAMES, spot: 'Close-up' };

export function createDeck(actions: UiActions) {
  const playing = el('strong', {});
  const play = deckButton({
    name: 'Play',
    kind: 'play',
    label: playing,
    key: replayKey('play'),
    act: () => actions.replay.toggle(),
  });
  const step = (direction: 1 | -1): HTMLElement =>
    deckButton({
      name: direction < 0 ? 'One picture back' : 'One picture on',
      kind: 'step',
      label: '',
      key: replayKey(direction < 0 ? 'earlier' : 'later'),
      act: () => actions.replay.step(direction),
    });
  const speeds = new Map(
    REPLAY_SPEEDS.map((speed): [ReplaySpeed, HTMLElement] => [
      speed,
      deckButton({
        name: SPEED_NAMES[speed],
        kind: 'speed',
        label: el('span', {}, SPEED_LABELS[speed]),
        key: speedKey(speed),
        act: () => actions.replay.setSpeed(speed),
      }),
    ]),
  );
  const setSpeed = onChange((chosen: ReplaySpeed) => {
    for (const [speed, button] of speeds) {
      button.setAttribute('aria-pressed', String(speed === chosen));
    }
  });
  const word = (text: string): HTMLElement => el('span', { class: 'deck-word' }, text);
  const setPlaying = onChange((label: string) => {
    playing.textContent = label;
    rename(play, label);
  });
  const camera = el('strong', {});
  const nextCamera = deckButton({
    name: 'Camera',
    kind: 'camera',
    label: el('span', {}, el('span', { class: 'deck-what' }, 'Camera: '), camera),
    key: pageKey('camera'),
    act: () => actions.nextCamera(),
  });
  const setCamera = onChange((name: string) => {
    camera.textContent = name;
    rename(nextCamera, `Camera: ${name}, next`);
  });

  return {
    element: el(
      'div',
      { class: 'deck-row' },
      el('div', {}, step(-1), play, step(1)),
      deckButton({
        name: 'Watch it again',
        label: word('Again'),
        key: replayKey('again'),
        act: () => actions.replay.again(),
      }),
      el('div', { class: 'deck-speeds', role: 'group', 'aria-label': 'Speed' }, ...speeds.values()),
      el(
        'div',
        { class: 'deck-end' },
        nextCamera,
        deckButton({
          name: 'Close the replay',
          label: word('Close'),
          key: pageKey('pause'),
          act: () => actions.closeReplay(),
        }),
      ),
    ),
    draw({ isPlaying, speed, camera }: ReplayState) {
      setPlaying(isPlaying ? 'Stop' : 'Play');
      setSpeed(speed);
      setCamera(NAMES[camera]);
    },
    focus: () => play.focus({ preventScroll: true }),
  };
}
