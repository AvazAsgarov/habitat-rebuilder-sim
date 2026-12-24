/** The keys that walk round the spot of a scene. They are there only while they do something. */
import type { ReplayCamera } from '../../../render/types';
import { spotKey } from '../../logic/key-names';
import { el, onChange } from '../../parts/dom';
import { cluster, keycaps } from '../../parts/keycaps';

export function createSpotKeys() {
  const element = el(
    'p',
    { class: 'plate spot-keys', hidden: true },
    cluster([spotKey('higher'), spotKey('left'), spotKey('lower'), spotKey('right')]),
    el('span', {}, 'Look around'),
    keycaps([spotKey('back'), spotKey('nearer')]),
    el('span', {}, 'Zoom'),
  );
  return {
    element,
    draw: onChange((camera: ReplayCamera) => {
      element.hidden = camera !== 'spot';
    }),
  };
}
