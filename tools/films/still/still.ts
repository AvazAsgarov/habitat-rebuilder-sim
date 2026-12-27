/** Draws the place behind the menu without a robot, as the page shows it until the field is there. */
import { idlePose, type CameraPose } from '../../../src/render/cameras';
import { STRIDE } from '../../../src/sim/frame';
import type { SceneFrame } from '../../../src/sim/types';
import type { Team } from '../../../src/spec/field';
import { View } from '../../../src/render/view';
import { STILL } from '../../../src/ui/logic/still';

interface Drawn {
  readonly layers: { mask: number };
}

/** The parts of the view that this picture takes into its own hands. */
interface Inside {
  readonly menu: {
    readonly scene: { readonly carried: readonly number[] };
    frame(seconds: number): SceneFrame;
    camera(): CameraPose;
  };
  readonly match: { readonly robots: readonly { readonly meshes: readonly Drawn[] }[] };
  readonly contacts: { readonly mesh: Drawn };
}

/** Pixels. The page shows it out of focus, so it can be small. */
const WIDTH = 640;
/** Drawn this many times as large, so that the small picture has smooth edges. */
const FINER = 3;

async function draw(team: Team): Promise<string> {
  const canvas = document.createElement('canvas');
  const options = {
    quality: 'high',
    pieceLook: 'colour',
    camera: 'driver',
    aimGuide: false,
  } as const;
  const view = new View(canvas, options);
  const { menu } = view as unknown as Inside;
  const frame = menu.frame.bind(menu);
  // Nobody knows yet which robot the player has chosen, so there is none, and nothing in its hand.
  menu.frame = (seconds) => {
    const scene = frame(seconds);
    for (const i of menu.scene.carried) scene.pieces[i * STRIDE + 1] = -1;
    return scene;
  };
  menu.camera = () => {
    const pose = idlePose(0, STILL.window, STILL.covered, team);
    const [across, down] = STILL.spot;
    return {
      ...pose,
      fov: 2 * Math.atan(STILL.margin * Math.tan(pose.fov / 2)),
      shift: [2 * across - 1, 1 - 2 * down],
    };
  };
  view.resize(
    (WIDTH * FINER) / devicePixelRatio,
    (WIDTH * FINER) / STILL.aspect / devicePixelRatio,
    16,
  );
  view.showIdle('class-bot-plus', { team, calm: true });
  const { contacts, match } = view as unknown as Inside;
  // The dark spot under it is a thing of its own.
  for (const { layers } of [contacts.mesh, ...match.robots.flatMap(({ meshes }) => meshes)])
    layers.mask = 0;
  await view.firstPicture();
  view.render(performance.now());
  const small = new OffscreenCanvas(WIDTH, Math.round(WIDTH / STILL.aspect));
  const pen = small.getContext('2d')!;
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(canvas, 0, 0, small.width, small.height);
  view.dispose();
  const bytes = new Uint8Array(
    await (await small.convertToBlob({ type: 'image/webp', quality: 0.5 })).arrayBuffer(),
  );
  return btoa(String.fromCharCode(...bytes));
}

Object.assign(window, { draw });
document.title = 'ready';
