import { sleep } from './utils.js';

export class SendError extends Error {
  constructor(message, { permanent = false, status = null } = {}) {
    super(message);
    this.permanent = permanent;
    this.status = status;
  }
}

function errorFromStatus(status, body) {
  const permanent = status >= 400 && status < 500 && status !== 429;
  return new SendError(`HTTP ${status}: ${String(body).slice(0, 300)}`, { permanent, status });
}

function requestTimeoutSignal(config) {
  const ms = Number(config.requestTimeoutMs ?? 15000);
  return ms > 0 ? AbortSignal.timeout(ms) : undefined;
}

async function sendViaBrevo(config, message, { fetchImpl = fetch } = {}) {
  const response = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    signal: requestTimeoutSignal(config),
    headers: {
      'api-key': config.brevoApiKey,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { name: config.senderName, email: config.senderEmail },
      to: [{ email: message.to, name: message.toName }],
      replyTo: config.replyTo ? { email: config.replyTo } : undefined,
      subject: message.subject,
      htmlContent: message.html,
      textContent: message.text,
    }),
  });
  const body = await response.text();
  if (!response.ok) throw errorFromStatus(response.status, body);
  try { return JSON.parse(body).messageId ?? 'ok'; } catch { return 'ok'; }
}

async function sendViaResend(config, message, { fetchImpl = fetch } = {}) {
  const response = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    signal: requestTimeoutSignal(config),
    headers: {
      authorization: `Bearer ${config.resendApiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from: `${config.senderName} <${config.senderEmail}>`,
      to: [message.to],
      reply_to: config.replyTo || undefined,
      subject: message.subject,
      html: message.html,
      text: message.text,
    }),
  });
  const body = await response.text();
  if (!response.ok) throw errorFromStatus(response.status, body);
  try { return JSON.parse(body).id ?? 'ok'; } catch { return 'ok'; }
}

export function createMailer(config, { fetchImpl = fetch, nodemailerImport = () => import('nodemailer'), sleepImpl = sleep } = {}) {
  let smtpTransport = null;

  async function sendViaSMTP(cfg, message) {
    if (!smtpTransport) {
      let nodemailer;
      try {
        ({ default: nodemailer } = await nodemailerImport());
      } catch {
        throw new SendError(
          'O modo SMTP precisa do nodemailer. Rode: npm install nodemailer',
          { permanent: true }
        );
      }
      smtpTransport = nodemailer.createTransport({
        host: cfg.smtpHost,
        port: Number(cfg.smtpPort || 587),
        secure: Number(cfg.smtpPort) === 465,
        auth: { user: cfg.smtpUser, pass: cfg.smtpPass },
      });
    }
    const info = await smtpTransport.sendMail({
      // Object form: a display name can never change the address.
      from: { name: cfg.senderName, address: cfg.senderEmail },
      to: { name: message.toName, address: message.to },
      replyTo: cfg.replyTo || undefined,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    return info.messageId;
  }

  const providers = {
    brevo: (cfg, msg) => sendViaBrevo(cfg, msg, { fetchImpl }),
    resend: (cfg, msg) => sendViaResend(cfg, msg, { fetchImpl }),
    smtp: sendViaSMTP,
  };

  async function sendWithRetry(message) {
    const send = providers[config.provider];
    if (!send) {
      return { ok: false, attempts: 0, error: `Provedor desconhecido: "${config.provider}".` };
    }

    const maxAttempts = Number(config.maxSendAttempts || 4);
    let lastError = null;
    let attemptsMade = 0;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      attemptsMade = attempt;
      try {
        const messageId = await send(config, message);
        return { ok: true, messageId, attempts: attempt };
      } catch (err) {
        lastError = err;
        if (err.permanent) break;
        if (attempt === maxAttempts) break;
        const backoff = Math.round(1000 * 2 ** (attempt - 1) * (1 + Math.random() * 0.3));
        await sleepImpl(backoff);
      }
    }

    return {
      ok: false,
      attempts: attemptsMade,
      error: lastError?.message || 'erro desconhecido',
      permanent: Boolean(lastError?.permanent),
    };
  }

  async function close() {
    if (smtpTransport?.close) {
      smtpTransport.close();
    }
    smtpTransport = null;
  }

  return { sendWithRetry, close };
}

export async function sendWithRetry(config, message, deps) {
  const mailer = createMailer(config, deps);
  try {
    return await mailer.sendWithRetry(message);
  } finally {
    await mailer.close();
  }
}
