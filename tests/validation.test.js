import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { csvToObjects } from '../src/csv.js';
import { validateRows, diffParticipantsWithDraw } from '../src/validation.js';

test('validateRows aceita BOM, CRLF, ponto e vírgula e cabeçalhos em português', () => {
  const rows = csvToObjects('\uFEFFnome;email;excluir\r\nAna;ANA@x.com;bia@x.com\r\nBia;bia@x.com;\r\n');
  const { participants, errors } = validateRows(rows);
  assert.deepEqual(errors, []);
  assert.deepEqual(participants[0], { id: 'ana@x.com', name: 'Ana', email: 'ana@x.com', exclude: ['bia@x.com'] });
});

test('diffParticipantsWithDraw aponta quem entrou e quem saiu', () => {
  const pairs = [{ giver: { email: 'a@x.com' } }];
  assert.deepEqual(diffParticipantsWithDraw(pairs, [{ email: 'b@x.com' }]),
    { added: ['b@x.com'], removed: ['a@x.com'] });
});

test('módulos usados no navegador não importam Node', async () => {
  for (const file of ['csv.js', 'validation.js', 'template.js']) {
    const source = await readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');
    for (const [, target] of source.matchAll(/from '([^']+)'/g)) {
      assert.ok(['./csv.js'].includes(target), `${file} importa ${target}`);
    }
  }
});
