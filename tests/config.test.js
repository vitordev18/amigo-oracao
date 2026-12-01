import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadConfig, getMissingCredentials, resolveParticipantsFile } from '../src/config.js';

const makeEnv = (map) => (...names) => {
  for (const n of names) {
    if (map[n] !== undefined && map[n] !== '') return map[n];
  }
  return undefined;
};

describe('loadConfig', () => {
  it('applies defaults and normalizes Portuguese aliases', () => {
    const cfg = loadConfig({
      requireCredentials: false,
      getEnv: makeEnv({
        PROVEDOR: 'RESEND',
        MODO_SORTEIO: 'livre',
        REMETENTE_NOME: 'Ministério',
        EVENTO_NOME: 'Vigília',
      }),
    });
    assert.equal(cfg.provider, 'resend');
    assert.equal(cfg.drawMode, 'free');
    assert.equal(cfg.senderName, 'Ministério');
    assert.equal(cfg.eventName, 'Vigília');
    assert.equal(cfg.sendIntervalMs, 700);
    assert.equal(cfg.maxSendAttempts, 4);
  });

  it('throws when required credentials are missing', () => {
    assert.throws(
      () => loadConfig({ requireCredentials: true, getEnv: makeEnv({ PROVIDER: 'brevo' }) }),
      /SENDER_EMAIL, BREVO_API_KEY/
    );
  });

  it('validates SMTP credentials properly', () => {
    const missing = getMissingCredentials({
      provider: 'smtp',
      senderEmail: 'a@b.com',
      smtpHost: '',
      smtpUser: '',
    });
    assert.deepEqual(missing, ['SMTP_HOST/SMTP_USER']);
  });
});

describe('resolveParticipantsFile', () => {
  it('prefers PARTICIPANTS_FILE env var over default candidates', () => {
    const resolved = resolveParticipantsFile({
      rootDir: '/app',
      getEnv: makeEnv({ PARTICIPANTS_FILE: 'data/custom.csv' }),
      exists: () => false,
    });
    assert.equal(resolved, path.resolve('/app', 'data/custom.csv'));
  });

  it('falls back to participantes.csv when participants.csv does not exist', () => {
    const resolved = resolveParticipantsFile({
      rootDir: '/app',
      getEnv: makeEnv({}),
      exists: (p) => p.endsWith('participantes.csv'),
    });
    assert.equal(resolved, path.join('/app', 'participantes.csv'));
  });
});
