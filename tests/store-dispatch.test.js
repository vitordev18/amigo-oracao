import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fingerprint } from '../src/draw.js';
import {
  saveDraw,
  loadAndVerifyDraw,
  diffParticipantsWithDraw,
  readLogPartitioned,
} from '../src/store.js';
import { sendAll } from '../src/dispatch.js';

const samplePairs = [
  {
    giver: { name: 'Ana Silva', email: 'ana@example.com' },
    receiver: { name: 'Bruno Lima', email: 'bruno@example.com' },
  },
  {
    giver: { name: 'Bruno Lima', email: 'bruno@example.com' },
    receiver: { name: 'Ana Silva', email: 'ana@example.com' },
  },
];

describe('store & dispatch', () => {
  it('saves, loads, and detects tampering in draw.json', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'amigo-store-'));
    const drawPath = path.join(dir, 'output', 'draw.json');
    try {
      const hash = fingerprint(samplePairs);
      await saveDraw(drawPath, {
        event: 'Teste',
        generatedAt: new Date().toISOString(),
        mode: 'cycle',
        attempts: 1,
        fingerprint: hash,
        total: 2,
        pairs: samplePairs,
      });

      const loaded = await loadAndVerifyDraw(drawPath);
      assert.equal(loaded.pairs.length, 2);

      // Tamper with receiver
      const tampered = {
        ...loaded.data,
        pairs: [
          { ...samplePairs[0], receiver: { name: 'Outro', email: 'outro@example.com' } },
          samplePairs[1],
        ],
      };
      await writeFile(drawPath, JSON.stringify(tampered), 'utf8');
      await assert.rejects(() => loadAndVerifyDraw(drawPath), /Integridade|impressão digital/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('diffs participants against draw pairs', () => {
    const { added, removed } = diffParticipantsWithDraw(samplePairs, [
      { email: 'ana@example.com' },
      { email: 'carla@example.com' },
    ]);
    assert.deepEqual(added, ['carla@example.com']);
    assert.deepEqual(removed, ['bruno@example.com']);
  });

  it('partitions logs by fingerprint and resumes unsent participants', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'amigo-dispatch-'));
    const logPath = path.join(dir, 'sends.jsonl');
    const fp = fingerprint(samplePairs);
    try {
      await writeFile(
        logPath,
        [
          JSON.stringify({ draw: 'old-fp', email: 'x@example.com', status: 'sent' }),
          JSON.stringify({ draw: fp, email: 'ana@example.com', status: 'sent', name: 'Ana Silva' }),
          JSON.stringify({ draw: fp, email: 'bruno@example.com', status: 'failed', name: 'Bruno Lima' }),
        ].join('\n') + '\n',
        'utf8'
      );

      const { state, foreignCount } = await readLogPartitioned(logPath, { drawFingerprint: fp });
      assert.equal(state.size, 2);
      assert.equal(foreignCount, 1);

      const events = [];
      const sentTo = [];
      const summary = await sendAll({
        config: { eventName: 'Teste', sendIntervalMs: 0 },
        pairs: samplePairs,
        logPath,
        drawFingerprint: fp,
        dryRun: false,
        onProgress: (e) => events.push(e.type),
        sleepFn: async () => {},
        mailer: {
          sendWithRetry: async (msg) => {
            sentTo.push(msg.to);
            return { ok: true, messageId: 'ok-1', attempts: 1 };
          },
          close: async () => {},
        },
      });

      assert.equal(summary.skipped, 1);
      assert.equal(summary.sent.length, 1);
      assert.equal(summary.failed.length, 0);
      assert.deepEqual(sentTo, ['bruno@example.com']);
      assert.deepEqual(events, ['start', 'sending', 'sent']);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
