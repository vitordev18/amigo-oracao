import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as dns } from 'node:dns';
import { checkMX } from '../src/mx.js';

const fail = (code) => async () => { throw Object.assign(new Error(code), { code }); };

test('checkMX separa falha conclusiva de inconclusiva', async (t) => {
  t.mock.method(dns, 'resolveMx', async (domain) => {
    if (domain === 'ok.com') return [{ exchange: 'mx', priority: 1 }];
    return fail(domain === 'lento.com' ? 'ETIMEOUT' : 'ENOTFOUND')();
  });
  t.mock.method(dns, 'resolve', async (domain) => {
    if (domain === 'soa.com') return ['1.1.1.1'];
    return fail('ENOTFOUND')();
  });
  const warnings = await checkMX(
    ['ok.com', 'soa.com', 'lento.com', 'nada.com'].map((d) => ({ name: d, email: `a@${d}` })),
  );
  assert.equal(warnings.length, 2);
  assert.match(warnings[0], /lento\.com.*inconclusiva/);
  assert.match(warnings[1], /nada\.com.*não parece receber/);
});
