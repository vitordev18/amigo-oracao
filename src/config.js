import path from 'node:path';
import { existsSync } from 'node:fs';
import { env } from './utils.js';

export const DEFAULT_ROOT = path.resolve(import.meta.dirname, '..');

export function resolveParticipantsFile({ rootDir = DEFAULT_ROOT, exists = existsSync, getEnv = env } = {}) {
  const fromEnv = getEnv('PARTICIPANTS_FILE', 'ARQUIVO_PARTICIPANTES');
  if (fromEnv) return path.resolve(rootDir, fromEnv);
  for (const candidate of ['participants.csv', 'participantes.csv']) {
    const full = path.join(rootDir, candidate);
    if (exists(full)) return full;
  }
  return path.join(rootDir, 'participants.csv');
}

export function resolvePaths(options = {}) {
  const rootDir = options.rootDir ?? DEFAULT_ROOT;
  return {
    rootDir,
    participantsFile: resolveParticipantsFile(options),
    drawFile: path.join(rootDir, 'output', 'draw.json'),
    logFile: path.join(rootDir, 'output', 'sends.jsonl'),
    previewFile: path.join(rootDir, 'previa-email.html'),
  };
}

export function getMissingCredentials(config) {
  const missing = [];
  if (!config.senderEmail) missing.push('SENDER_EMAIL');
  if (config.provider === 'brevo' && !config.brevoApiKey) missing.push('BREVO_API_KEY');
  if (config.provider === 'resend' && !config.resendApiKey) missing.push('RESEND_API_KEY');
  if (config.provider === 'smtp' && (!config.smtpHost || !config.smtpUser)) {
    missing.push('SMTP_HOST/SMTP_USER');
  }
  return missing;
}

export function loadConfig({ requireCredentials = true, getEnv = env } = {}) {
  const config = {
    provider: (getEnv('PROVIDER', 'PROVEDOR') || 'brevo').toLowerCase(),
    brevoApiKey: getEnv('BREVO_API_KEY'),
    resendApiKey: getEnv('RESEND_API_KEY'),
    smtpHost: getEnv('SMTP_HOST'),
    smtpPort: getEnv('SMTP_PORT'),
    smtpUser: getEnv('SMTP_USER'),
    smtpPass: getEnv('SMTP_PASS'),
    senderName: getEnv('SENDER_NAME', 'REMETENTE_NOME') || 'Amigo Oração',
    senderEmail: getEnv('SENDER_EMAIL', 'REMETENTE_EMAIL'),
    replyTo: getEnv('REPLY_TO', 'RESPONDER_PARA') || '',
    eventName: getEnv('EVENT_NAME', 'EVENTO_NOME') || 'Amigo Oração',
    revealDate: (getEnv('REVEAL_DATE', 'DATA_REVELACAO') || '').trim(),
    revealClock: (getEnv('REVEAL_CLOCK', 'HORARIO_REVELACAO') || '').trim(),
    verse: getEnv('VERSE', 'VERSICULO') || '',
    logoUrl: getEnv('LOGO_URL') || '',
    drawMode: (getEnv('DRAW_MODE', 'MODO_SORTEIO') || 'cycle').toLowerCase(),
    sendIntervalMs: Number(getEnv('SEND_INTERVAL_MS', 'INTERVALO_MS') || 700),
    maxSendAttempts: Number(getEnv('MAX_SEND_ATTEMPTS', 'MAX_TENTATIVAS_ENVIO') || 4),
    requestTimeoutMs: Number(getEnv('REQUEST_TIMEOUT_MS') || 15000),
  };

  if (config.drawMode === 'ciclo') config.drawMode = 'cycle';
  if (config.drawMode === 'livre') config.drawMode = 'free';

  if (requireCredentials) {
    const missing = getMissingCredentials(config);
    if (missing.length) {
      throw new Error(`Faltam variáveis no .env: ${missing.join(', ')}`);
    }
  }
  return config;
}
