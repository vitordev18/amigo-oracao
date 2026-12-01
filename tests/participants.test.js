import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadParticipants } from '../src/participants.js';

async function withTempCSV(content, fn) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'amigo-test-'));
  const file = path.join(dir, 'participants.csv');
  await writeFile(file, content, 'utf8');
  try {
    return await fn(file);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

describe('loadParticipants', () => {
  it('loads valid participants and resolves exclusions', async () => {
    const res = await withTempCSV(
      'nome,email,excluir\nAna,ana@example.com,bruno@example.com|naoexiste@example.com\nBruno,bruno@example.com,bruno@example.com\n',
      loadParticipants
    );
    assert.equal(res.errors.length, 0);
    assert.equal(res.participants.length, 2);
    assert.deepEqual(res.participants[0].exclude, ['bruno@example.com']);
    assert.deepEqual(res.participants[1].exclude, []);
    assert.ok(res.warnings.some((w) => w.includes('naoexiste@example.com')));
    assert.ok(res.warnings.some((w) => w.includes('apenas 2 participantes')));
  });

  it('flags invalid emails, suspicious domains, and duplicates', async () => {
    const res = await withTempCSV(
      'name,email\nAna,ana@gmial.com\nBruno,invalid-email\nCarla,carla@example.com\nCarla2,carla@example.com\n',
      loadParticipants
    );
    assert.ok(res.errors.some((e) => e.includes('gmial.com')));
    assert.ok(res.errors.some((e) => e.includes('e-mail inválido')));
    assert.ok(res.errors.some((e) => e.includes('e-mail duplicado')));
    assert.ok(res.errors.some((e) => e.includes('Só há 1 participante válido')));
  });

  it('flags empty CSV', async () => {
    const res = await withTempCSV('name,email\n', loadParticipants);
    assert.ok(res.errors.some((e) => e.includes('vazio')));
  });
});
