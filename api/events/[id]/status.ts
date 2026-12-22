import { getMissingCredentials } from '../../../src/config.js';
import { mailConfig, sendState, validateList } from '../../_lib/domain.js';
import { route } from '../../_lib/route.js';

export const handler = route(async ({ event, db }) => {
  const { participants, errors } = validateList(await db.listParticipants(event.id));
  const missing = getMissingCredentials(mailConfig(event));
  const draw = await db.getActiveDraw(event.id);
  const logs = draw ? [...sendState(await db.listLogs(event.id, draw.fingerprint)).values()] : [];
  const sent = logs.filter((r) => r.status === 'sent').length;
  const failed = logs.filter((r) => r.status === 'failed').length;

  let step = 'done';
  if (!draw && (errors.length || participants.length < 2)) step = 'participants';
  else if (!draw && missing.length) step = 'config';
  else if (!draw) step = 'draw';
  else if (sent < draw.total) step = 'send';

  return {
    step,
    participants: participants.length,
    errors: errors.length,
    missingConfig: missing,
    draw: draw && {
      total: draw.total,
      mode: draw.mode,
      fingerprint: draw.fingerprint,
      generatedAt: draw.generated_at,
      structure: draw.structure_audit,
    },
    sent,
    failed,
    pending: draw ? draw.total - sent - failed : 0,
  };
});

export const GET = (req: Request) => handler(req);
