/** Colours and finishes, in one place so that the whole picture stays in tune. */
import type { Team } from '../../spec/field';
import type { PieceKind } from '../../spec/pieces';
import type { Finish } from './sculpt';

/** From the field towards the light: high windows on the drivers' left. */
export const SUN = [-0.52, 1.18, 0.4] as const;

export const TEAM_COLOR: Record<Team, number> = { blue: 0x1557d6, red: 0xd31f26 };

export const MAT_COLOR = 0x7a7e82;
export const TAPE_COLOR = { blue: 0x1c5fd0, red: 0xc92a2c, green: 0x2f9e4f } as const;
export const BIN_COLOR: Record<Team, number> = { blue: 0x0f4fcf, red: 0xd0161d };
export const RUBBER_COLOR = 0x37383a;
export const LID_COLOR = 0xf4bf00;

export const FOAM_WHITE = 0xeae9e6;
/** The official posters paint the same pieces differently, so each kind gets both colours. */
export const POSTER_COLORS: Record<PieceKind, readonly number[]> = {
  block: [0x2a6be0, 0x4fae32],
  cone: [0xf58220, 0xf7b91d],
};

export const ALUMINIUM: Finish = { color: 0xa6a9ad, roughness: 0.5, metalness: 1 };
export const STEEL: Finish = { color: 0xb4b5b8, roughness: 0.28, metalness: 1 };
export const BLACK_RAIL: Finish = { color: 0x292b2e, roughness: 0.38 };
export const BLACK_PART: Finish = { color: 0x232427, roughness: 0.55 };
export const CHARCOAL: Finish = { color: 0x35373b, roughness: 0.5 };
export const HOLE: Finish = { color: 0x08080a, roughness: 0.9 };
export const NYLON: Finish = { color: 0xe4e4e0, roughness: 0.5 };
export const ORANGE: Finish = { color: 0xf0561d, roughness: 0.45 };
export const TIRE: Finish = { color: 0x1e1f21, roughness: 0.82 };
export const PAD: Finish = { color: 0x424345, roughness: 0.95 };
/** Foam that is softer than the pads. */
export const CUSHION: Finish = { color: 0x6b6e74, roughness: 0.98 };
/** Soft rubber wheels that take in the foam pieces. */
export const SOFT_WHEEL: Finish = { color: 0xc9ccca, roughness: 0.9 };
export const RUBBER_BAND: Finish = { color: 0xc58a34, roughness: 0.45 };
export const CABLE: Finish = { color: 0x17181a, roughness: 0.55 };
export const CABLE_RED: Finish = { color: 0xb3161c, roughness: 0.5 };
