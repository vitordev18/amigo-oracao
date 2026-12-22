import { csvToObjects } from '../../../../src/csv.js';
import { validateRows } from '../../../../src/validation.js';
import type { NewParticipant } from './store';

/** Same parser and rules as the API and the CLI. */
export function parseParticipantsCsv(text: string) {
  const { participants, errors, warnings } = validateRows(csvToObjects(text));
  const rows: NewParticipant[] = participants.map((p) => ({
    name: p.name,
    email: p.email,
    excludes: p.exclude,
  }));
  return { rows, errors, warnings };
}
