import { promises as dns } from 'node:dns';

export async function checkMX(participants) {
  const domains = [...new Set(participants.map((p) => p.email.split('@')[1]))];
  const status = new Map();

  await Promise.all(domains.map(async (domain) => {
    try {
      const records = await dns.resolveMx(domain);
      if (records.length > 0) return status.set(domain, { ok: true });
    } catch (err) {
      if (!['ENODATA', 'ENOTFOUND'].includes(err.code)) {
        return status.set(domain, { inconclusive: true, reason: err.code || 'falha de DNS' });
      }
    }
    try {
      await dns.resolve(domain);
      status.set(domain, { ok: true, implicit: true });
    } catch {
      status.set(domain, { ok: false });
    }
  }));

  const warnings = [];
  for (const participant of participants) {
    const result = status.get(participant.email.split('@')[1]);
    if (result?.ok) continue;
    warnings.push(result?.inconclusive
      ? `${participant.name} <${participant.email}> — não foi possível consultar o DNS ` +
        `(${result.reason}). Verificação inconclusiva: o e-mail pode estar correto.`
      : `${participant.name} <${participant.email}> — o domínio não parece receber e-mail ` +
        '(sem MX e sem registro A).');
  }
  return warnings;
}
