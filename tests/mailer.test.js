import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createMailer } from '../src/mailer.js';

const baseConfig = {
  provider: 'brevo',
  brevoApiKey: 'key-123',
  senderName: 'Test',
  senderEmail: 'sender@example.com',
  maxSendAttempts: 4,
  requestTimeoutMs: 5000,
};

const sampleMsg = {
  to: 'user@example.com',
  toName: 'User',
  subject: 'Hi',
  text: 'Hello',
  html: '<p>Hello</p>',
};

describe('createMailer', () => {
  it('stops immediately on permanent 4xx error and reports attempts = 1', async () => {
    let calls = 0;
    const mailer = createMailer(baseConfig, {
      sleepImpl: async () => {},
      fetchImpl: async () => {
        calls++;
        return new Response('Bad Request', { status: 400 });
      },
    });
    const res = await mailer.sendWithRetry(sampleMsg);
    assert.equal(res.ok, false);
    assert.equal(res.permanent, true);
    assert.equal(res.attempts, 1);
    assert.equal(calls, 1);
  });

  it('retries transient 429/5xx errors and succeeds', async () => {
    let calls = 0;
    const mailer = createMailer({ ...baseConfig, provider: 'resend', resendApiKey: 're_123' }, {
      sleepImpl: async () => {},
      fetchImpl: async () => {
        calls++;
        if (calls < 3) return new Response('Rate limited', { status: 429 });
        return new Response(JSON.stringify({ id: 'msg-42' }), { status: 200 });
      },
    });
    const res = await mailer.sendWithRetry(sampleMsg);
    assert.equal(res.ok, true);
    assert.equal(res.attempts, 3);
    assert.equal(res.messageId, 'msg-42');
  });

  it('handles unknown provider cleanly', async () => {
    const mailer = createMailer({ ...baseConfig, provider: 'unknown' });
    const res = await mailer.sendWithRetry(sampleMsg);
    assert.equal(res.ok, false);
    assert.equal(res.attempts, 0);
    assert.match(res.error, /Provedor desconhecido/);
  });

  it('reuses SMTP transport within a single mailer instance and closes it', async () => {
    let transportsCreated = 0;
    let closed = false;
    let sentCount = 0;
    const mailer = createMailer({
      ...baseConfig,
      provider: 'smtp',
      smtpHost: 'smtp.example.com',
      smtpPort: 587,
      smtpUser: 'u',
      smtpPass: 'p',
    }, {
      nodemailerImport: async () => ({
        default: {
          createTransport: () => {
            transportsCreated++;
            return {
              sendMail: async () => ({ messageId: `id-${++sentCount}` }),
              close: () => { closed = true; },
            };
          },
        },
      }),
    });

    const r1 = await mailer.sendWithRetry(sampleMsg);
    const r2 = await mailer.sendWithRetry(sampleMsg);
    await mailer.close();

    assert.equal(r1.ok, true);
    assert.equal(r2.ok, true);
    assert.equal(transportsCreated, 1);
    assert.equal(closed, true);
  });
});
