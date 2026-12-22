import { getMissingCredentials } from '../../../src/config.js';
import { sendAll } from '../../../src/dispatch.js';
import { fingerprint, verifyDraw } from '../../../src/draw.js';
import { createMailer } from '../../../src/mailer.js';
import { diffParticipantsWithDraw } from '../../../src/validation.js';
import type { LogRow, PairRow } from '../../_lib/db.js';
import { mailConfig, sendState } from '../../_lib/domain.js';
import { ApiError } from '../../_lib/http.js';
import { route } from '../../_lib/route.js';

// The budget stops new recipients; the slowest single one (4 timeouts + backoff, ~70 s)
// still fits in maxDuration (120 s), and the lease outlives the function.
const BUDGET_MS = 20_000;
const LEASE_MS = 150_000;

export interface SendDeps {
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
  budgetMs?: number;
}

function toDomainPairs(rows: PairRow[]) {
  const person = (name: string, email: string) => ({ id: email, name, email, exclude: [] });
  return rows.map((r) => ({
    giver: person(r.giver_name, r.giver_email),
    receiver: person(r.receiver_name, r.receiver_email),
  }));
}

/** Provider error bodies may echo the message, which names the friend. */
function redact(error: string | null, pair: PairRow): string | null {
  if (!error) return null;
  const words = [pair.receiver_name, pair.receiver_email, ...pair.receiver_name.split(/\s+/)];
  return words
    .filter((word) => word.length > 2)
    .reduce(
      (text, word) =>
        text.replace(new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '***'),
      error,
    );
}

export const handler = route<SendDeps>(async ({ event, db, body, deps }) => {
  const started = Date.now();
  const dryRun = body.dryRun !== false; // a real send has to be asked for
  // Failures newer than this are not retried again within the same run.
  const since = typeof body.since === 'string' ? body.since : new Date(started).toISOString();
  const sinceMs = Date.parse(since);
  if (Number.isNaN(sinceMs)) throw new ApiError(400, 'Campo "since" inválido.');

  const draw = await db.getActiveDraw(event.id);
  if (!draw) throw new ApiError(409, 'Nenhum sorteio encontrado. Sorteie primeiro.');

  const config = mailConfig(event);
  const missing = dryRun ? [] : getMissingCredentials(config);
  if (missing.length) throw new ApiError(400, `Configuração incompleta: ${missing.join(', ')}`);

  if (!(await db.acquireLease(draw.id, LEASE_MS))) {
    throw new ApiError(409, 'Há um envio em andamento. Aguarde e tente de novo.');
  }

  try {
    const rows = await db.getPairs(draw.id);
    const pairs = toDomainPairs(rows);
    try {
      verifyDraw(pairs, pairs.map((p) => p.giver));
    } catch {
      throw new ApiError(409, 'Integridade do sorteio comprometida.');
    }
    if (pairs.length !== draw.total || fingerprint(pairs) !== draw.fingerprint) {
      throw new ApiError(409, 'Integridade do sorteio comprometida.');
    }
    const diff = diffParticipantsWithDraw(pairs, await db.listParticipants(event.id));
    if (diff.added.length || diff.removed.length) {
      throw new ApiError(409, 'A lista de participantes mudou depois do sorteio.', diff);
    }

    const byGiver = new Map(rows.map((r) => [r.giver_email, r]));
    const mailer = dryRun ? null : createMailer(config, deps);
    let summary;
    try {
      summary = await sendAll({
        config,
        pairs,
        drawFingerprint: draw.fingerprint,
        logPath: '',
        dryRun,
        mailer,
        sleepFn: deps.sleepImpl,
        // shortcut: a simulation runs in one request; batch it if lists pass ~500 people.
        shouldStop: () => !dryRun && Date.now() - started >= (deps.budgetMs ?? BUDGET_MS),
        store: {
          async read() {
            const state = sendState(await db.listLogs(event.id, draw.fingerprint));
            const done = new Map();
            for (const [email, row] of state) {
              const triedInThisRun = Date.parse(row.created_at) >= sinceMs;
              // dispatch skips "sent"; failures of this run are marked so to end the loop.
              if (row.status === 'sent' || (!dryRun && triedInThisRun)) {
                done.set(email, { status: 'sent' });
              }
            }
            return { state: done, foreignCount: 0 };
          },
          async append(record: {
            at: string;
            name: string;
            email: string;
            status: LogRow['status'];
            attempts: number;
            messageId: string | null;
            error: string | null;
          }) {
            await db.appendLog({
              event_id: event.id,
              draw_fingerprint: draw.fingerprint,
              participant_email: record.email,
              participant_name: record.name,
              status: record.status,
              attempts: record.attempts,
              message_id: record.messageId,
              error: redact(record.error, byGiver.get(record.email)!),
              created_at: record.at,
            });
          },
        },
      });
    } finally {
      await mailer?.close();
    }

    const state = [...sendState(await db.listLogs(event.id, draw.fingerprint)).values()];
    const sent = state.filter((r) => r.status === 'sent').length;
    if (!dryRun) await db.setStatus(event.id, sent === pairs.length ? 'sent' : 'sending');

    return {
      dryRun,
      since,
      total: pairs.length,
      sent,
      failed: state.filter((r) => r.status === 'failed').length,
      simulated: dryRun ? summary.sent.length : 0,
      pending: summary.pending,
      done: summary.pending === 0,
    };
  } finally {
    await db.releaseLease(draw.id);
  }
});

export const POST = (req: Request) => handler(req);
