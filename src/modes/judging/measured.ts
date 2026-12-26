/** What there is to call in every match of the list, see tools/measure-judged. */
import type { Violation } from './calls';
import logs from './measured.json' with { type: 'json' };

export const MEASURED_LOGS = logs as readonly (readonly Violation[])[];
