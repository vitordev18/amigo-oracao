import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { verifyDraw, fingerprint } from './draw.js';

export async function readLogPartitioned(logPath, { drawFingerprint = null } = {}) {
  const state = new Map();
  let foreignCount = 0;

  if (!existsSync(logPath)) return { state, foreignCount };
  const content = await readFile(logPath, 'utf8');
  const foreignEmails = new Set();

  for (const line of content.split('\n')) {
    if (!line.trim()) continue;
    try {
      const record = JSON.parse(line);
      if (drawFingerprint && record.draw !== drawFingerprint) {
        foreignEmails.add(record.email);
        continue;
      }
      state.set(record.email, record);
    } catch { /* linha truncada por queda abrupta */ }
  }

  foreignCount = foreignEmails.size;
  return { state, foreignCount };
}

export async function readLog(logPath, { drawFingerprint = null } = {}) {
  const { state } = await readLogPartitioned(logPath, { drawFingerprint });
  return state;
}

export async function saveDraw(filePath, data) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
}

export async function loadDraw(filePath) {
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(await readFile(filePath, 'utf8'));
  } catch {
    return null;
  }
}

export async function loadAndVerifyDraw(filePath) {
  const data = JSON.parse(await readFile(filePath, 'utf8'));
  const pairs = data.pairs.map((pair) => ({
    giver: { ...pair.giver, id: pair.giver.email, exclude: [] },
    receiver: { ...pair.receiver, id: pair.receiver.email, exclude: [] },
  }));

  verifyDraw(pairs, pairs.map((p) => p.giver));
  if (fingerprint(pairs) !== data.fingerprint) {
    throw new Error('A impressão digital não confere: draw.json foi alterado.');
  }
  return { data, pairs };
}

export function diffParticipantsWithDraw(pairs, participants) {
  const drawn = new Set(pairs.map((p) => p.giver.email));
  const listed = new Set(participants.map((p) => p.email));
  const added = [...listed].filter((email) => !drawn.has(email));
  const removed = [...drawn].filter((email) => !listed.has(email));
  return { added, removed };
}
