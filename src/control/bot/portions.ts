import type { Survey } from './survey';

const ROUNDS_PER_STEP = 60;
const LOOKS_PER_STEP = 14;

/** Divides the thinking into small portions, one for each physics step. */
export class Portions {
  private rounds = 0;
  private looked = 0;

  constructor(
    private readonly survey: Survey,
    private readonly looksPerStep = LOOKS_PER_STEP,
  ) {}

  /** Call once in every round. True when the rest has to wait for the next step. */
  isEnough(): boolean {
    this.rounds += 1;
    const looks = this.survey.looked - this.looked;
    if (this.rounds < ROUNDS_PER_STEP && looks < this.looksPerStep) return false;
    this.rounds = 0;
    this.looked = this.survey.looked;
    return true;
  }
}
