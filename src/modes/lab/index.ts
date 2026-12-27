/** The strategy lab: the same robot on the same fields with different plans. */
export { curveOf, firstField, middleOf, type CurvePoint } from './curves';
export { finished, type LabMatch, type LabView } from './matches';
export { modeOf, runPlan, type LabChoice, type PlanRun, type Second } from './run-plan';
export { summaryOf, type Summary } from './summary';
export {
  isClearlyAhead,
  middleRuns,
  sharedSeeds,
  verdictOn,
  type Standing,
  type Verdict,
} from './verdict';
