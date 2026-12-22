import { validateRows } from '../../src/validation.js';
import { buildSubject, buildText, buildHTML } from '../../src/template.js';
import type { EventRow, LogRow, ParticipantRow } from './db.js';

export interface Participant {
  id: string;
  name: string;
  email: string;
  exclude: string[];
}

export function validateList(rows: ParticipantRow[]): {
  participants: Participant[];
  errors: string[];
  warnings: string[];
} {
  return validateRows(
    rows.map((p) => ({ name: p.name, email: p.email, exclude: (p.excludes ?? []).join('|') })),
  );
}

export function mailConfig(event: EventRow) {
  const env = process.env;
  return {
    provider: event.provider,
    brevoApiKey: env.BREVO_API_KEY,
    resendApiKey: env.RESEND_API_KEY,
    smtpHost: env.SMTP_HOST,
    smtpPort: env.SMTP_PORT,
    smtpUser: env.SMTP_USER,
    smtpPass: env.SMTP_PASS,
    senderName: event.sender_name,
    senderEmail: event.sender_email,
    replyTo: event.reply_to,
    eventName: event.name,
    revealDate: event.reveal_date,
    revealClock: event.reveal_clock,
    verse: event.verse,
    logoUrl: event.logo_url,
    sendIntervalMs: 700,
    maxSendAttempts: 4,
    requestTimeoutMs: 15000,
  };
}

export function sampleMessage(event: EventRow) {
  const context = {
    name: 'Ana',
    friend: 'João Carlos da Silva',
    event: event.name,
    revealDate: event.reveal_date,
    revealClock: event.reveal_clock,
    verse: event.verse,
    logoUrl: event.logo_url,
  };
  return { subject: buildSubject(context), text: buildText(context), html: buildHTML(context) };
}

/** "sent" wins; otherwise the latest real attempt; simulations never count. */
export function sendState(logs: LogRow[]): Map<string, LogRow> {
  const state = new Map<string, LogRow>();
  for (const row of logs) {
    if (row.status === 'simulated') continue;
    if (state.get(row.participant_email)?.status === 'sent') continue;
    state.set(row.participant_email, row);
  }
  return state;
}
