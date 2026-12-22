import { sampleMessage } from '../../_lib/domain.js';
import { route } from '../../_lib/route.js';

export const handler = route(async ({ event }) => sampleMessage(event));

export const POST = (req: Request) => handler(req);
