import './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.BREVO_API_KEY = 'test-key';
const load = async (name) => (await import(`../../api/events/[id]/${name}.ts`)).handler;
const [validate, preview, sendTest, draw, send, status, report] = await Promise.all(
  ['validate', 'preview', 'test', 'draw', 'send', 'status', 'report'].map(load),
);

const EVENT = '11111111-1111-1111-1111-111111111111';
const NAMES = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa'];

function memoryDb(names = NAMES) {
  const db = {
    event: {
      id: EVENT, owner_id: 'owner', name: 'Evento', reveal_date: '', reveal_clock: '', verse: '',
      logo_url: '', draw_mode: 'cycle', provider: 'brevo', sender_name: 'Org',
      sender_email: 'org@x.com', reply_to: '', status: 'draft',
    },
    participants: names.map((name, i) => ({
      id: `p${i}`, name, email: `${name.toLowerCase()}@x.com`, excludes: [],
    })),
    draw: null, pairs: [], logs: [], lease: false,
    getUserId: async (token) => (token === 'bad' ? null : token),
    getEvent: async (id) => (id === EVENT ? db.event : null),
    listParticipants: async () => db.participants,
    async createDraw(d) {
      if (db.logs.some((l) => l.status === 'sent')) return 'DRAW_ALREADY_SENT';
      if (db.draw && !d.p_force) return 'DRAW_EXISTS';
      db.draw = {
        id: 'd1', mode: d.p_mode, total: d.p_pairs.length, fingerprint: d.p_fingerprint,
        generated_at: new Date().toISOString(), structure_audit: d.p_structure,
      };
      db.pairs = d.p_pairs;
      return null;
    },
    getActiveDraw: async () => db.draw,
    getPairs: async () => db.pairs,
    listLogs: async () => db.logs,
    appendLog: async (row) => void db.logs.push(row),
    acquireLease: async () => (db.lease ? false : (db.lease = true)),
    releaseLease: async () => void (db.lease = false),
    setStatus: async (_id, value) => void (db.event.status = value),
  };
  return db;
}

async function call(handler, db, { body, token = 'owner', id = EVENT, query = '', deps } = {}) {
  const response = await handler(
    new Request(`http://localhost/api/events/${id}/x${query}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    db,
    deps,
  );
  return { status: response.status, data: await response.json() };
}

/** Fake Brevo: records who got mail; `fail` lists addresses that get a 400. */
function provider(fail = []) {
  const delivered = [];
  return {
    delivered,
    deps: {
      sleepImpl: async () => {},
      fetchImpl: async (_url, init) => {
        const payload = JSON.parse(init.body);
        const to = payload.to[0].email;
        // Echo the whole message, as a hostile error body would.
        if (fail.includes(to)) return new Response(payload.textContent, { status: 400 });
        delivered.push(to);
        return Response.json({ messageId: 'm' });
      },
    },
  };
}

test('401 sem token ou inválido; 403 para evento alheio ou inexistente', async () => {
  const db = memoryDb();
  for (const handler of [validate, preview, sendTest, draw, send, status, report]) {
    assert.equal((await call(handler, db, { body: {}, token: null })).status, 401);
    assert.equal((await call(handler, db, { body: {}, token: 'bad' })).status, 401);
    assert.equal((await call(handler, db, { body: {}, token: 'outro' })).status, 403);
    assert.equal((await call(handler, db, { body: {}, id: 'nao-e-uuid' })).status, 403);
  }
});

test('400 para entrada inválida e 500 sem vazar a mensagem interna', async () => {
  const db = memoryDb(['Ana']);
  assert.equal((await call(draw, db, { body: {} })).status, 400);
  assert.equal((await call(draw, db, { body: '{' })).status, 400);
  assert.equal((await call(sendTest, db, { body: { to: 'x' } })).status, 400);
  db.listParticipants = async () => { throw new Error('segredo'); };
  const failure = await call(validate, db, { body: {} });
  assert.deepEqual(failure, { status: 500, data: { error: 'Erro interno.' } });
});

test('preview e teste usam só o exemplo e marcam [TESTE]', async () => {
  const db = memoryDb();
  assert.match((await call(preview, db, { body: {} })).data.text, /João Carlos da Silva/);
  let subject;
  const deps = { fetchImpl: async (_u, init) => { subject = JSON.parse(init.body).subject; return Response.json({}); } };
  assert.equal((await call(sendTest, db, { body: { to: 'eu@x.com' }, deps })).status, 200);
  assert.match(subject, /^\[TESTE\] /);
});

test('sorteio responde só a auditoria e não é sobrescrito sem force', async () => {
  const db = memoryDb();
  const first = await call(draw, db, { body: {} });
  assert.deepEqual(Object.keys(first.data).sort(), ['attempts', 'fingerprint', 'mode', 'structure', 'total']);
  assert.equal((await call(draw, db, { body: {} })).status, 409);
  assert.equal((await call(draw, db, { body: { force: true } })).status, 200);
});

test('sigilo: nenhuma resposta nem log de envio revela o par', async () => {
  const db = memoryDb();
  await call(draw, db, { body: {} });
  const { delivered, deps } = provider(['ana@x.com']);
  const responses = [
    await call(send, db, { body: {}, deps }),
    await call(send, db, { body: { dryRun: false }, deps }),
    await call(status, db),
    await call(report, db),
  ];
  assert.equal(delivered.length, 4);
  const friend = db.pairs.find((p) => p.giver_email === 'ana@x.com').receiver_name;
  // Every name is a giver somewhere, so check Ana's own row and the stored error.
  const anaRow = responses[3].data.rows.find((r) => r.email === 'ana@x.com');
  assert.equal(anaRow.status, 'failed');
  assert.ok(!anaRow.error.includes(friend), 'erro do provedor revela o amigo');
  assert.ok(!JSON.stringify([responses, db.logs]).includes('receiver'));
});

test('lotes não repetem envios; nova execução reenvia só as falhas', async () => {
  const db = memoryDb();
  await call(draw, db, { body: {} });

  const simulation = await call(send, db, { body: {} });
  assert.deepEqual([simulation.data.simulated, simulation.data.sent], [5, 0]);

  const broken = provider(['carla@x.com']);
  // Budget 0 ms would send nobody, so give each request room for exactly one recipient.
  let since;
  let result;
  for (let i = 0; i < 10; i++) {
    let stopAfterOne = 0;
    const realNow = Date.now;
    Date.now = () => realNow() + (stopAfterOne++ > 1 ? 60_000 : 0);
    try {
      result = (await call(send, db, { body: { dryRun: false, since }, deps: broken.deps })).data;
    } finally {
      Date.now = realNow;
    }
    since = result.since;
    if (result.done) break;
  }
  assert.equal(result.done, true);
  assert.deepEqual([result.sent, result.failed], [4, 1]);
  assert.equal(new Set(broken.delivered).size, broken.delivered.length);

  await new Promise((resolve) => setTimeout(resolve, 5));
  const fixed = provider();
  const retry = await call(send, db, { body: { dryRun: false }, deps: fixed.deps });
  assert.deepEqual(fixed.delivered, ['carla@x.com']);
  assert.equal(retry.data.sent, 5);
  assert.equal(db.event.status, 'sent');
  assert.equal((await call(draw, db, { body: { force: true } })).status, 409);
});

test('envio bloqueado: sem sorteio, lista alterada, envio concorrente', async () => {
  const db = memoryDb();
  assert.equal((await call(send, db, { body: {} })).status, 409);
  await call(draw, db, { body: {} });
  db.lease = true;
  assert.equal((await call(send, db, { body: {} })).status, 409);
  db.lease = false;
  db.participants = db.participants.slice(1);
  assert.equal((await call(send, db, { body: { dryRun: false } })).status, 409);
  assert.equal(db.lease, false);
});

test('respostas de sorteio, envio e status não citam nenhum participante', async () => {
  const db = memoryDb();
  const { deps } = provider();
  const responses = [
    await call(draw, db, { body: {} }),
    await call(send, db, { body: {}, deps }),
    await call(send, db, { body: { dryRun: false }, deps }),
    await call(status, db),
  ];
  const text = JSON.stringify(responses);
  for (const { name, email } of db.participants) {
    assert.ok(!text.includes(name) && !text.includes(email), `resposta cita ${name}`);
  }
});
