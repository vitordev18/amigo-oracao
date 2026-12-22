import { TestBed } from '@angular/core/testing';
import { Store } from './store';
import { SUPABASE } from './supabase';

/** Fake query builder: records the writes and resolves like supabase-js. */
function fake(upsertError: { message: string } | null) {
  const writes: string[] = [];
  const existing = [{ id: 'old', name: 'Velho', email: 'old@x.com', excludes: [] }];
  const builder = () => {
    let result: unknown = { data: null, error: null };
    const chain: Record<string, unknown> = {
      upsert: () => ((writes.push('upsert'), (result = { data: null, error: upsertError })), chain),
      delete: () => (writes.push('delete'), chain),
      select: () => ((result = { data: existing, error: null }), chain),
      then: (resolve: (value: unknown) => unknown) => resolve(result),
    };
    for (const name of ['eq', 'order', 'range', 'in']) chain[name] = () => chain;
    return chain;
  };
  TestBed.configureTestingModule({
    providers: [{ provide: SUPABASE, useValue: { from: builder } }],
  });
  return { writes, store: TestBed.inject(Store) };
}

const rows = [{ name: 'Ana', email: 'ana@x.com', excludes: [] }];

describe('Store.replaceParticipants', () => {
  it('upserts before removing who left the list', async () => {
    const { writes, store } = fake(null);
    await store.replaceParticipants('e1', rows);
    expect(writes).toEqual(['upsert', 'delete']);
  });

  it('removes nobody when the upsert fails', async () => {
    const { writes, store } = fake({ message: 'boom' });
    await expect(store.replaceParticipants('e1', rows)).rejects.toThrow('boom');
    expect(writes).toEqual(['upsert']);
  });
});
