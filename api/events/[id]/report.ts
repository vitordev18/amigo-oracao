import { sendState } from '../../_lib/domain.js';
import { route } from '../../_lib/route.js';

export const handler = route(async ({ event, db }) => {
  const draw = await db.getActiveDraw(event.id);
  if (!draw) return { rows: [] };
  const state = sendState(await db.listLogs(event.id, draw.fingerprint));
  // Only giver fields leave this function.
  const rows = (await db.getPairs(draw.id))
    .map(({ giver_name: name, giver_email: email }) => {
      const log = state.get(email);
      return {
        name,
        email,
        status: log?.status ?? 'pending',
        attempts: log?.attempts ?? 0,
        error: log?.error ?? null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  return { rows };
});

export const GET = (req: Request) => handler(req);
