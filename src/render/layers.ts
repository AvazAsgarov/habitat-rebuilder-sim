/** The layers of the cameras. Everything on the field is in layer 0, and every camera draws that. */
export const LAYERS = {
  /** What the light of the replay shines on, once more for its outlines. */
  lit: 1,
  /** People and things in the hall. The small picture of the hand leaves them out. */
  scenery: 2,
} as const;
