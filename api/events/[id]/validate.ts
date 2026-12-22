import { checkMX } from '../../../src/mx.js';
import { validateList } from '../../_lib/domain.js';
import { route } from '../../_lib/route.js';

export const handler = route(async ({ event, db, url }) => {
  const { participants, errors, warnings } = validateList(await db.listParticipants(event.id));
  if (url.searchParams.get('mx') === 'true') warnings.push(...(await checkMX(participants)));
  return { total: participants.length, errors, warnings };
});

export const POST = (req: Request) => handler(req);
