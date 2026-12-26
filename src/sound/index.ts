/** The sound of a match. The page calls createSoundView once and tells it what it tells the picture. */
import type { Volume } from '../progress/types';
import type { Made } from './make';
import type { ToMaker } from './maker';
import type { SoundView } from './types';
import { Sound, type SoundSource } from './view';

export type { Listeners, SoundView } from './types';

export const createSoundView = (volume: Volume): SoundView => new Sound(volume, besideThePage());

/** The sounds are worked out in a worker. It starts with the first click, not with the page. */
function besideThePage(): SoundSource {
  let maker: Worker | null = null;
  const ask = (message: ToMaker): void => maker?.postMessage(message);
  return {
    sounds(rate, take) {
      maker = new Worker(new URL('./maker.ts', import.meta.url), { type: 'module' });
      maker.onmessage = ({ data }: MessageEvent<Made>) => take(data);
      ask({ type: 'sounds', rate });
    },
    crowd: () => ask({ type: 'crowd' }),
    dispose: () => maker?.terminate(),
  };
}
