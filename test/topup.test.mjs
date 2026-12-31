import test from 'node:test';
import assert from 'node:assert/strict';
import { routing, topUp } from '../relay/topup.js';
import { credits } from '../site/credits.js';
import config from '../site/config.js';

const A = 'tz1YvBm4Rm9C2md793u1sCukC47G8C1qsZ5m';
test('routing equals a real mainnet deposit (opZ8hXZaYfEU4yoNbe86ii598dYFihkGAiRQKQJYQtenBkmogqj)', () => {
  assert.equal(routing(A), '01dad80196000091a7dc308894ba0df05f81fc1da97b20006146f8c0');
  assert.throws(() => routing('KT1Q1VUWPzfjY5H6qw43VyUXGttdBtabfHHW'));
});
test('P9: a top-up only credits the relay itself, keeps a reserve and skips small amounts', async () => {
  const calls = [];
  const l1 = (balance) => ({
    signer: { publicKeyHash: async () => A }, tz: { getBalance: async () => ({ toNumber: () => balance }) },
    contract: { transfer: async (p) => { calls.push(p); return { hash: 'o', status: 'applied', confirmation: async () => {} }; } },
  });
  assert.equal(await topUp(l1(1_199_999)), null);
  assert.equal(calls.length, 0);
  assert.equal(await topUp(l1(5_000_000)), 'o');
  assert.equal(calls[0].amount, 4_800_000);
  assert.equal(calls[0].parameter.value.args[1].bytes, routing(A));
});
test('credits count whole entries, and a failed read is never shown as zero', async () => {
  const reply = (r) => async () => r;
  assert.deepEqual(await credits(reply(Response.json(String(config.entryCost * 3 - 1)))), { tez: (config.entryCost * 3 - 1) / 1e6, entries: 2 });
  await assert.rejects(credits(reply(new Response('', { status: 500 }))));
  await assert.rejects(credits(reply(Response.json({ error: 'x' }))));
});
test('the pages show the address that pays', async () => {
  const { readFileSync } = await import('node:fs');
  for (const f of ['index', 'financer']) assert.ok(readFileSync(new URL(`../site/${f}.html`, import.meta.url), 'utf8').includes(config.payer));
});
test('euro values are readable, and a missing quote falls back to the dated rate', async () => {
  const { euros, rate } = await import('../site/euros.js');
  assert.deepEqual([euros(0.001, 0.188), euros(0.4, 0.188), euros(1000, 0.188)], ['0,02\u00a0centime', '0,08\u00a0€', '188\u00a0€']);
  assert.deepEqual(await rate(async () => Response.json({ eur: 0.2 })), { eur: 0.2, live: true });
  for (const bad of [async () => Response.json({ eur: 0 }), async () => { throw new Error('down'); }, async () => new Response('x', { status: 500 })])
    assert.deepEqual(await rate(bad), { eur: config.eurPerTez, live: false });
});
