import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createCounts } from '../relay/counts.js';
import { handle } from '../relay/notary.js';

const file = () => `${mkdtempSync('/tmp/counts-')}/c.json`;
const post = (body, origin = 'https://o') => new Request('http://r/', { method: 'POST', headers: { origin }, body: JSON.stringify(body) });
const env = { ORIGIN: 'https://o,https://p' };

test('P11: only daily totals of known events are stored, and they survive a restart', () => {
  const f = file();
  let clock = Date.UTC(2027, 0, 1, 23);
  const c = createCounts(f, () => clock);
  for (const k of ['home:fr', 'home:fr', 'verified']) assert.ok(c.add(k));
  for (const k of ['home:xx', 'other', '__proto__', '', null, 4, ['home:fr']]) assert.equal(c.add(k), false);
  c.save();
  const again = createCounts(f, () => clock);
  clock += 7_200_000;
  again.add('give:ja');
  again.save();
  assert.deepEqual(JSON.parse(readFileSync(f)), { '2027-01-01': { 'home:fr': 2, verified: 1 }, '2027-01-02': { 'give:ja': 1 } });
});
test('events count only from our pages and never reach the notary', async () => {
  const seen = [];
  const count = (k) => { seen.push(k); return k === 'home:fr'; };
  const never = () => assert.fail('notarized');
  assert.equal((await handle(post({ count: 'home:fr' }), env, never, 'ip', count)).status, 200);
  assert.equal((await handle(post({ count: 'bad' }), env, never, 'ip', count)).status, 400);
  assert.equal((await handle(post({ count: 'home:fr' }, 'https://evil'), env, never, 'ip', count)).status, 400);
  assert.deepEqual(seen, ['home:fr', 'bad']);
});
test('an entry is counted when it is paid, not when it already existed', async () => {
  const seen = [];
  const commitment = 'a'.repeat(64);
  for (const operation of ['oX', null]) await handle(post({ commitment }), env, async () => ({ status: 200, body: { operation } }), 'ip', (k) => seen.push(k));
  assert.deepEqual(seen, ['notarized']);
});
