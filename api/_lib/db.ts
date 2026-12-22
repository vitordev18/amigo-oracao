import { createClient } from '@supabase/supabase-js';

export interface EventRow {
  id: string;
  owner_id: string;
  name: string;
  reveal_date: string;
  reveal_clock: string;
  verse: string;
  logo_url: string;
  draw_mode: 'cycle' | 'free';
  provider: 'brevo' | 'resend' | 'smtp';
  sender_name: string;
  sender_email: string;
  reply_to: string;
  status: string;
}

export interface ParticipantRow {
  id: string;
  name: string;
  email: string;
  excludes: string[];
}

export interface DrawRow {
  id: string;
  mode: string;
  total: number;
  fingerprint: string;
  generated_at: string;
  structure_audit: unknown;
}

export interface PairRow {
  giver_name: string;
  giver_email: string;
  receiver_name: string;
  receiver_email: string;
}

export interface LogRow {
  event_id: string;
  draw_fingerprint: string;
  participant_email: string;
  participant_name: string;
  status: 'simulated' | 'sent' | 'failed';
  attempts: number;
  message_id: string | null;
  error: string | null;
  created_at: string;
}

export interface NewDraw {
  p_event_id: string;
  p_mode: string;
  p_attempts: number;
  p_fingerprint: string;
  p_structure: unknown;
  p_pairs: (PairRow & { giver_id: string; receiver_id: string })[];
  p_force: boolean;
}

export interface Db {
  getUserId(token: string): Promise<string | null>;
  getEvent(id: string): Promise<EventRow | null>;
  listParticipants(eventId: string): Promise<ParticipantRow[]>;
  /** Returns the business error code raised by create_draw, or null on success. */
  createDraw(draw: NewDraw): Promise<string | null>;
  getActiveDraw(eventId: string): Promise<DrawRow | null>;
  getPairs(drawId: string): Promise<PairRow[]>;
  listLogs(eventId: string, fingerprint: string): Promise<LogRow[]>;
  appendLog(row: LogRow): Promise<void>;
  acquireLease(drawId: string, ms: number): Promise<boolean>;
  releaseLease(drawId: string): Promise<void>;
  setStatus(eventId: string, status: string): Promise<void>;
}

const PAGE = 1000; // PostgREST returns at most this many rows per request.

type Result<T> = PromiseLike<{ data: T | null; error: { message: string } | null }>;

async function one<T>(query: Result<T>): Promise<T | null> {
  const { data, error } = await query;
  if (error) throw new Error(`db: ${error.message}`);
  return data;
}

async function all<T>(page: (from: number, to: number) => Result<T[]>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const batch = (await one(page(from, from + PAGE - 1))) ?? [];
    rows.push(...batch);
    if (batch.length < PAGE) return rows;
  }
}

export function supabaseDb(): Db {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY ausentes.');
  const client = createClient(url, key, { auth: { persistSession: false } });

  return {
    async getUserId(token) {
      const { data, error } = await client.auth.getUser(token);
      return error ? null : data.user.id;
    },
    getEvent: (id) => one<EventRow>(client.from('events').select('*').eq('id', id).maybeSingle()),
    listParticipants: (eventId) =>
      all<ParticipantRow>((from, to) =>
        client
          .from('participants')
          .select('id,name,email,excludes')
          .eq('event_id', eventId)
          .order('created_at')
          .order('id')
          .range(from, to),
      ),
    async createDraw(draw) {
      const { error } = await client.rpc('create_draw', draw);
      if (!error) return null;
      const code = /DRAW_EXISTS|DRAW_ALREADY_SENT|SEND_IN_PROGRESS/.exec(error.message)?.[0];
      if (!code) throw new Error(`db: ${error.message}`);
      return code;
    },
    getActiveDraw: (eventId) =>
      one<DrawRow>(
        client
          .from('draws')
          .select('id,mode,total,fingerprint,generated_at,structure_audit')
          .eq('event_id', eventId)
          .is('superseded_at', null)
          .maybeSingle(),
      ),
    getPairs: (drawId) =>
      all<PairRow>((from, to) =>
        client
          .from('draw_pairs')
          .select('giver_name,giver_email,receiver_name,receiver_email')
          .eq('draw_id', drawId)
          .order('id')
          .range(from, to),
      ),
    listLogs: (eventId, fingerprint) =>
      all<LogRow>((from, to) =>
        client
          .from('send_logs')
          .select('*')
          .eq('event_id', eventId)
          .eq('draw_fingerprint', fingerprint)
          .order('id')
          .range(from, to),
      ),
    async appendLog(row) {
      await one(client.from('send_logs').insert(row));
    },
    async acquireLease(drawId, ms) {
      const now = new Date();
      const rows = await one<{ id: string }[]>(
        client
          .from('draws')
          .update({ send_lease_until: new Date(now.getTime() + ms).toISOString() })
          .eq('id', drawId)
          .is('superseded_at', null)
          .or(`send_lease_until.is.null,send_lease_until.lt.${now.toISOString()}`)
          .select('id'),
      );
      return (rows?.length ?? 0) > 0;
    },
    async releaseLease(drawId) {
      await one(client.from('draws').update({ send_lease_until: null }).eq('id', drawId));
    },
    async setStatus(eventId, status) {
      await one(client.from('events').update({ status }).eq('id', eventId));
    },
  };
}
