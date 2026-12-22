import './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'http://supabase.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
const { supabaseDb } = await import('../../api/_lib/db.ts');

/** Fake PostgREST: records each request and answers with what `reply` returns. */
function fake(t, reply) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (input, init = {}) => {
    const url = new URL(input);
    calls.push({ url, method: init.method, headers: new Headers(init.headers), body: init.body });
    const [body, status = 200] = reply(url, calls.length);
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  });
  return calls;
}

test('listas maiores que 1000 linhas são paginadas', async (t) => {
  const calls = fake(t, (_url, n) => [Array.from({ length: n === 1 ? 1000 : 3 }, () => ({}))]);
  assert.equal((await supabaseDb().listLogs('e1', 'fp')).length, 1003);
  assert.deepEqual(calls.map((c) => c.url.searchParams.get('offset')), ['0', '1000']);
  assert.equal(calls[0].url.searchParams.get('draw_fingerprint'), 'eq.fp');
});

test('a trava só é obtida em sorteio ativo e sem trava válida', async (t) => {
  const calls = fake(t, (_url, n) => [n === 1 ? [{ id: 'd1' }] : []]);
  assert.equal(await supabaseDb().acquireLease('d1', 1000), true);
  assert.equal(await supabaseDb().acquireLease('d1', 1000), false);
  const query = calls[0].url.searchParams;
  assert.equal(calls[0].method, 'PATCH');
  assert.equal(query.get('superseded_at'), 'is.null');
  assert.match(query.get('or'), /send_lease_until\.is\.null,send_lease_until\.lt\./);
});

test('createDraw devolve o código de negócio e propaga o resto', async (t) => {
  const messages = ['DRAW_EXISTS', 'connection lost'];
  fake(t, (_url, n) => [{ message: messages[n - 1] }, 400]);
  const db = supabaseDb();
  assert.equal(await db.createDraw({}), 'DRAW_EXISTS');
  await assert.rejects(db.createDraw({}), /connection lost/);
});
