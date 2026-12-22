import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { sleep, color } from './utils.js';
import { createMailer } from './mailer.js';
import { buildSubject, buildText, buildHTML } from './template.js';
import { readLogPartitioned, readLog, saveDraw } from './store.js';

export { readLog, saveDraw };

export async function sendAll({
  config,
  pairs,
  logPath,
  drawFingerprint,
  dryRun = false,
  onProgress = () => {},
  mailer: injectedMailer = /** @type {any} */ (null),
  sleepFn = sleep,
  store: injectedStore = /** @type {any} */ (null),
  shouldStop = () => false,
}) {
  const store = injectedStore ?? fileStore({ logPath, drawFingerprint, dryRun });
  const { state: alreadyProcessed, foreignCount: foreignRecords } = await store.read();

  const queue = pairs.filter(({ giver }) => {
    const previous = alreadyProcessed.get(giver.email);
    if (!previous) return true;
    return previous.status !== 'sent';
  });

  const skipped = pairs.length - queue.length;
  onProgress({
    type: 'start',
    total: pairs.length,
    queued: queue.length,
    skipped,
    foreignRecords,
    dryRun,
  });

  const mailer = injectedMailer ?? (dryRun ? null : createMailer(config));
  const ownsMailer = !injectedMailer && Boolean(mailer);
  const results = [];

  try {
    for (let i = 0; i < queue.length; i++) {
      if (shouldStop()) break;
      const { giver, receiver } = queue[i];
      const context = {
        name: giver.name.split(' ')[0],
        friend: receiver.name,
        event: config.eventName,
        revealDate: config.revealDate,
        revealClock: config.revealClock,
        verse: config.verse,
        logoUrl: config.logoUrl,
      };

      const message = {
        to: giver.email,
        toName: giver.name,
        subject: buildSubject(context),
        text: buildText(context),
        html: buildHTML(context),
      };

      onProgress({ type: 'sending', index: i + 1, total: queue.length, giver });

      const result = dryRun
        ? { ok: true, messageId: 'simulado', attempts: 0 }
        : await mailer.sendWithRetry(message);

      const record = {
        at: new Date().toISOString(),
        draw: drawFingerprint,
        name: giver.name,
        email: giver.email,
        status: result.ok ? (dryRun ? 'simulated' : 'sent') : 'failed',
        attempts: result.attempts,
        messageId: result.messageId ?? null,
        error: result.error ?? null,
      };
      results.push(record);

      await store.append(record);

      onProgress({ type: 'sent', index: i + 1, total: queue.length, giver, result, record });

      if (!dryRun && i < queue.length - 1) await sleepFn(Number(config.sendIntervalMs || 700));
    }
  } finally {
    if (ownsMailer) await mailer.close();
  }

  const sent = results.filter((r) => r.status === 'sent' || r.status === 'simulated');
  const failed = results.filter((r) => r.status === 'failed');

  return { total: pairs.length, skipped, sent, failed, pending: queue.length - results.length };
}

function fileStore({ logPath, drawFingerprint, dryRun }) {
  return {
    async read() {
      await mkdir(path.dirname(logPath), { recursive: true });
      return readLogPartitioned(logPath, { drawFingerprint });
    },
    async append(record) {
      if (!dryRun) await appendFile(logPath, JSON.stringify(record) + '\n', 'utf8');
    },
  };
}

export function createConsoleProgress() {
  return (event) => {
    if (event.type === 'start') {
      console.log(color.info(`\nFila de envio: ${event.queued} de ${event.total} participantes.`));
      if (event.skipped > 0) {
        console.log(color.dim(`  (${event.skipped} já haviam sido enviados com sucesso)`));
      }
      if (event.foreignRecords > 0) {
        console.log(color.dim(`  (${event.foreignRecords} registro(s) de outro sorteio ignorados)`));
      }
      if (event.dryRun) {
        console.log(color.warn('  MODO SIMULAÇÃO — nenhum e-mail será realmente enviado.\n'));
      }
    } else if (event.type === 'sending') {
      const prefix = `[${String(event.index).padStart(3, ' ')}/${event.total}]`;
      process.stdout.write(`${prefix} ${event.giver.name} <${event.giver.email}> ... `);
    } else if (event.type === 'sent') {
      console.log(event.result.ok ? color.ok('OK') : color.error(`FALHA — ${event.result.error}`));
    }
  };
}

export function printSummary({ total, skipped, sent, failed }) {
  console.log(color.bold('\n─── RESUMO ───────────────────────────────'));
  console.log(`  Participantes ...... ${total}`);
  console.log(`  Já enviados antes .. ${skipped}`);
  console.log(color.ok(`  Enviados agora ..... ${sent.length}`));
  console.log(failed.length ? color.error(`  Falhas ............. ${failed.length}`)
                            : color.ok('  Falhas ............. 0'));

  if (failed.length) {
    console.log(color.error('\n  NÃO RECEBERAM:'));
    failed.forEach((f) => console.log(`    ✗ ${f.name} <${f.email}> — ${f.error}`));
    console.log(color.warn(
      '\n  Corrija o que for possível e rode "send --confirm" de novo.\n' +
      '  Quem já recebeu NÃO será reenviado.'
    ));
  } else {
    console.log(color.ok('\n  ✓ Todos os participantes foram notificados.'));
  }
  console.log(color.bold('──────────────────────────────────────────\n'));
}
