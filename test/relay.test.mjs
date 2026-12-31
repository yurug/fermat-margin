import test from 'node:test';
import assert from 'node:assert/strict';
import { createNotary, handle } from '../relay/notary.js';

const C = (n) => n.toString(16).padStart(64, '0');
function setup({ daily = 100, perIp = 100, include = true, fail = false } = {}) {
  const s = { sent: 0, active: 0, maxActive: 0, onChain: 0, clock: Date.UTC(2027, 0, 1), store: new Map() };
  const pending = [];
  globalThis.fetch = async () => {
    if (pending.length && include) { pending.pop(); s.active--; return Response.json({ string: '2027-01-01T00:00:00Z' }); }
    return new Response('', { status: 404 });
  };
  const tezos = { contract: { transfer: async () => {
    if (fail) throw new Error('boom');
    s.sent++; s.active++; s.maxActive = Math.max(s.maxActive, s.active); pending.push(1); return { hash: 'oX' };
  } } };
  const storage = { get: async (k) => s.store.get(k), put: async (k, v) => void s.store.set(k, v) };
  const env = { RPC: 'http://r', BIG_MAP: '1', CONTRACT: 'KT1', HOURLY_PER_IP: perIp, DAILY_LIMIT: daily, ORIGIN: 'https://o' };
  s.env = env;
  s.notarize = createNotary({ env, tezos, storage, now: () => s.clock, wait: async () => {} });
  return s;
}

test('P7: concurrent requests are sent one at a time', async () => {
  const s = setup();
  const rs = await Promise.all([1, 2, 3, 4].map((n) => s.notarize(C(n), 'a')));
  assert.deepEqual(rs.map((r) => r.status), [200, 200, 200, 200]);
  assert.equal(s.maxActive, 1);
});
test('P7: the daily limit holds, then resets the next day', async () => {
  const s = setup({ daily: 2 });
  for (const [n, want] of [[1, 200], [2, 200], [3, 429]]) assert.equal((await s.notarize(C(n), 'ip' + n)).status, want);
  assert.equal(s.sent, 2);
  s.clock += 86_400_000;
  assert.equal((await s.notarize(C(4), 'a')).status, 200);
});
test('the per-IP limit does not block other addresses', async () => {
  const s = setup({ perIp: 1 });
  assert.equal((await s.notarize(C(1), 'a')).status, 200);
  assert.equal((await s.notarize(C(2), 'a')).status, 429);
  assert.equal((await s.notarize(C(3), 'b')).status, 200);
});
test('P8: refused requests never enter the queue, and the queue is bounded', async () => {
  const s = setup({ perIp: 1 });
  let calls = 0;
  const chain = globalThis.fetch;
  globalThis.fetch = (...a) => { calls++; return chain(...a); };
  const flood = await Promise.all(Array.from({ length: 200 }, (_, i) => s.notarize(C(i + 1), 'attacker')));
  assert.equal(flood.filter((r) => r.status === 429).length, 199);
  assert.ok(calls <= 3);
  const many = await Promise.all(Array.from({ length: 50 }, (_, i) => s.notarize(C(i + 500), 'ip' + i)));
  assert.equal(many.filter((r) => r.status === 503).length, 30);
  assert.equal((await s.notarize(C(999), 'later')).status, 200);
});
test('a failure is reported and does not block the queue', async () => {
  const s = setup({ fail: true });
  assert.equal((await s.notarize(C(1), 'a')).status, 502);
  assert.equal((await s.notarize(C(2), 'a')).status, 502);
  assert.equal((await setup({ include: false }).notarize(C(1), 'a')).status, 504);
});
test('HTTP: only a POST with a 32-byte hex commitment reaches the chain', async () => {
  const s = setup();
  const call = (init) => handle(new Request('http://relay/', init), s.env, s.notarize);
  assert.equal((await call({})).status, 405);
  assert.equal((await call({ method: 'OPTIONS' })).status, 204);
  for (const body of ['', '{}', '{"commitment":"ab"}', '{"commitment":5}', JSON.stringify({ commitment: C(1).toUpperCase().replace(/0/g, 'G') })])
    assert.equal((await call({ method: 'POST', body })).status, 400);
  assert.equal(s.sent, 0);
  const ok = await call({ method: 'POST', body: JSON.stringify({ commitment: C(1) }) });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('Access-Control-Allow-Origin'), 'https://o');
});
test('CORS: each listed origin is accepted, any other is not', async () => {
  const s = setup();
  s.env.ORIGIN = 'https://a,https://b';
  const allow = async (origin) => (await handle(new Request('http://relay/', { method: 'OPTIONS', headers: { origin } }), s.env, s.notarize)).headers.get('Access-Control-Allow-Origin');
  assert.equal(await allow('https://b'), 'https://b');
  assert.equal(await allow('https://evil'), 'https://a');
});
