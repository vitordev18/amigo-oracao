import test from 'node:test';
import assert from 'node:assert/strict';
import { draw, drawStructure, fingerprint, verifyDraw } from '../src/draw.js';

const [a, b, c] = ['a', 'b', 'c'].map((n) => ({ id: n, name: n, email: `${n}@x.com`, exclude: [] }));
const ring = [{ giver: a, receiver: b }, { giver: b, receiver: c }, { giver: c, receiver: a }];

test('draw exige ao menos 2 participantes', () => {
  assert.throws(() => draw([a]), /ao menos 2/);
});

test('draw respeita a restrição nos dois sentidos', () => {
  const people = [{ ...a, exclude: ['b'] }, b, c, { id: 'd', name: 'd', email: 'd@x.com' }];
  for (let i = 0; i < 200; i++) {
    for (const { giver, receiver } of draw(people, { mode: 'free' }).pairs) {
      assert.ok(!['a>b', 'b>a'].includes(`${giver.id}>${receiver.id}`));
    }
  }
});

test('verifyDraw rejeita cada tipo de sorteio corrompido', () => {
  const people = [a, b, c];
  const cases = [
    [ring.slice(1), /2 pares para 3/],
    [[{ giver: a, receiver: { id: 'z' } }, ring[1], ring[2]], /fora da lista/],
    [[{ giver: a, receiver: a }, ring[1], ring[2]], /a si mesmo/],
    [[ring[0], { giver: a, receiver: c }, ring[2]], /mais de uma/],
    [[ring[0], { giver: b, receiver: a }, { giver: c, receiver: a }], /tirado 2x/],
  ];
  for (const [pairs, message] of cases) assert.throws(() => verifyDraw(pairs, people), message);
  assert.throws(() => verifyDraw(ring, people, new Map([['a', new Set(['b'])]])), /restrição/);
  assert.equal(verifyDraw(ring, people), true);
});

test('fingerprint não depende da ordem e muda com os pares', () => {
  assert.equal(fingerprint(ring), fingerprint([...ring].reverse()));
  assert.notEqual(fingerprint(ring), fingerprint([{ giver: a, receiver: c }, ...ring.slice(1)]));
  assert.match(fingerprint(ring), /^[0-9a-f]{16}$/);
});

test('drawStructure conta ciclos e pares recíprocos', () => {
  assert.deepEqual(drawStructure(ring), { totalCycles: 1, cycleSizes: [3], mutualPairs: 0 });
  assert.deepEqual(drawStructure([{ giver: a, receiver: b }, { giver: b, receiver: a }]),
    { totalCycles: 1, cycleSizes: [2], mutualPairs: 1 });
});
