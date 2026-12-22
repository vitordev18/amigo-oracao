import { readFile } from 'node:fs/promises';
import { color, csvToObjects } from './utils.js';
import { validateRows } from './validation.js';

export { checkMX } from './mx.js';

export async function loadParticipants(filePath) {
  const raw = await readFile(filePath, 'utf8');
  return validateRows(csvToObjects(raw));
}

export function printValidation({ participants, errors, warnings }) {
  console.log(color.bold(`\nParticipantes válidos: ${participants.length}`));
  if (warnings.length) {
    console.log(color.warn(`\nAvisos (${warnings.length}):`));
    warnings.forEach((w) => console.log('  • ' + w));
  }
  if (errors.length) {
    console.log(color.error(`\nErros bloqueantes (${errors.length}):`));
    errors.forEach((e) => console.log('  ✗ ' + e));
  } else {
    console.log(color.ok('\n✓ Nenhum erro bloqueante encontrado.'));
  }
}
