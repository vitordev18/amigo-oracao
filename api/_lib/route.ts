import { supabaseDb, type Db, type EventRow } from './db.js';
import { ApiError } from './http.js';

export interface Context<Deps> {
  event: EventRow;
  db: Db;
  url: URL;
  body: Record<string, unknown>;
  deps: Deps;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function readBody(req: Request): Promise<Record<string, unknown>> {
  if (req.method === 'GET') return {};
  const text = await req.text();
  if (!text) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // fall through
  }
  throw new ApiError(400, 'Corpo da requisição não é um JSON válido.');
}

/** Every route goes through here: JWT, then event ownership, then the handler. */
export function route<Deps = object>(run: (ctx: Context<Deps>) => Promise<object>) {
  return async (req: Request, db?: Db, deps?: Deps): Promise<Response> => {
    try {
      const database = db ?? supabaseDb();
      const token = /^Bearer (.+)$/.exec(req.headers.get('authorization') ?? '')?.[1];
      const userId = token ? await database.getUserId(token) : null;
      if (!userId) throw new ApiError(401, 'Sessão ausente ou expirada.');

      const url = new URL(req.url, 'http://localhost');
      const id = url.pathname.split('/')[3] ?? '';
      const event = UUID.test(id) ? await database.getEvent(id) : null;
      // Same answer for missing and foreign events, so ids cannot be probed.
      if (!event || event.owner_id !== userId) throw new ApiError(403, 'Sem acesso a este evento.');

      const body = await readBody(req);
      return Response.json(
        await run({ event, db: database, url, body, deps: (deps ?? {}) as Deps }),
      );
    } catch (error) {
      if (error instanceof ApiError) {
        return Response.json(
          { error: error.message, details: error.details },
          { status: error.status },
        );
      }
      // Never log the message: integrity errors can name a pair.
      console.error('unhandled', (error as Error).name);
      return Response.json({ error: 'Erro interno.' }, { status: 500 });
    }
  };
}
