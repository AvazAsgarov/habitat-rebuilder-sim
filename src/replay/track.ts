/** The way one robot drove, small enough for the storage of a browser. */
export interface Track {
  readonly robotId: string;
  /** Length of the run. */
  readonly seconds: number;
  /** Version of the simulator that recorded it: another physics is another race. */
  readonly version: string;
  /** Positions of all parts of the robot, several times a second, packed as text. */
  readonly samples: string;
}
