import { inject, Injectable } from '@angular/core';
import { SUPABASE } from './supabase';
import { DbError } from './task';

export interface EventConfig {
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
}
export interface PrayerEvent extends EventConfig {
  id: string;
  created_at: string;
}
export interface Participant {
  id: string;
  name: string;
  email: string;
  excludes: string[];
}
export type NewParticipant = Omit<Participant, 'id'>;

interface Reply<T> {
  data: T;
  error: { code?: string; message: string } | null;
}

function unwrap<T>({ data, error }: Reply<T>): T {
  if (!error) return data;
  if (error.code === '23505') throw new Error('Já existe um participante com este e-mail.');
  throw new DbError(error.message);
}

const PAGE = 1000;

/** Direct table access; row level security limits it to the signed-in organizer. */
@Injectable({ providedIn: 'root' })
export class Store {
  private readonly db = inject(SUPABASE);

  async events(): Promise<PrayerEvent[]> {
    return unwrap(
      await this.db.from('events').select('*').order('created_at', { ascending: false }),
    ) as PrayerEvent[];
  }

  async event(id: string): Promise<PrayerEvent> {
    return unwrap(await this.db.from('events').select('*').eq('id', id).single()) as PrayerEvent;
  }

  async createEvent(name: string): Promise<PrayerEvent> {
    return unwrap(
      await this.db.from('events').insert({ name }).select('*').single(),
    ) as PrayerEvent;
  }

  async updateEvent(id: string, config: Partial<EventConfig>): Promise<PrayerEvent> {
    return unwrap(
      await this.db.from('events').update(config).eq('id', id).select('*').single(),
    ) as PrayerEvent;
  }

  async deleteEvent(id: string): Promise<void> {
    unwrap(await this.db.from('events').delete().eq('id', id));
  }

  async participants(eventId: string): Promise<Participant[]> {
    const rows: Participant[] = [];
    for (let from = 0; ; from += PAGE) {
      const page = unwrap(
        await this.db
          .from('participants')
          .select('id,name,email,excludes')
          .eq('event_id', eventId)
          .order('name')
          .order('id')
          .range(from, from + PAGE - 1),
      ) as Participant[];
      rows.push(...page);
      if (page.length < PAGE) return rows;
    }
  }

  async saveParticipant(eventId: string, row: NewParticipant, id?: string): Promise<void> {
    const table = this.db.from('participants');
    unwrap(
      id
        ? await table.update(row).eq('id', id)
        : await table.insert({ ...row, event_id: eventId }),
    );
  }

  async removeParticipants(ids: string[]): Promise<void> {
    for (let i = 0; i < ids.length; i += 100) {
      unwrap(await this.db.from('participants').delete().in('id', ids.slice(i, i + 100)));
    }
  }

  /** Upsert first, delete leftovers after: a failure never leaves the list empty. */
  async replaceParticipants(eventId: string, rows: NewParticipant[]): Promise<void> {
    unwrap(
      await this.db.from('participants').upsert(
        rows.map((row) => ({ ...row, event_id: eventId })),
        { onConflict: 'event_id,email' },
      ),
    );
    const keep = new Set(rows.map((row) => row.email));
    const stale = (await this.participants(eventId)).filter((p) => !keep.has(p.email));
    await this.removeParticipants(stale.map((p) => p.id));
  }
}
