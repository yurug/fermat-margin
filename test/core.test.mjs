import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { commit, hashFile, keyHash, lookup, toHex, verify } from '../site/core.js';
import { encodeKey } from './taquito-oracle.mjs';

const config = { rpc: 'http://rpc', bigMap: '7', contract: 'KT1ours', network: 'NetX' };
const file = new Blob(['a marvelous proof']);
const salt = new Uint8Array(32).fill(9);
const DATE = '2026-12-30T21:00:00Z';
const chain = (present) => async () => present ? Response.json({ string: DATE }) : new Response('', { status: 404 });
const receipt = async () => ({
  network: 'NetX', contract: 'KT1ours', salt: toHex(salt), date: '1637-01-01T00:00:00Z',
  commitment: toHex(await commit(salt, await hashFile(file))),
});

test('keyHash agrees with Taquito, including leading zero bytes', async () => {
  for (const b of [0, 1, 127, 255]) {
    const c = new Uint8Array(32).fill(b);
    assert.equal(await keyHash(c), encodeKey(toHex(c)));
  }
});
test('P3: the commitment depends on the salt and is not the file hash', async () => {
  const h = await hashFile(file);
  assert.notEqual(toHex(await commit(salt, h)), toHex(h));
  assert.notEqual(toHex(await commit(salt, h)), toHex(await commit(new Uint8Array(32), h)));
});
test('P4: the date comes from the chain, not from the receipt', async () => {
  const r = await verify(config, file, await receipt(), chain(true));
  assert.equal(r.status, 'ok');
  assert.equal(r.date.toISOString(), '2026-12-30T21:00:00.000Z');
});
test('P4: a receipt for another contract or network is refused', async () => {
  for (const change of [{ contract: 'KT1evil' }, { network: 'NetY' }])
    assert.equal((await verify(config, file, { ...await receipt(), ...change }, chain(true))).status, 'other-contract');
});
test('P5: a changed file, salt or commitment does not verify', async () => {
  const r = await receipt();
  assert.equal((await verify(config, new Blob(['x']), r, chain(true))).status, 'file-mismatch');
  assert.equal((await verify(config, file, { ...r, salt: '00'.repeat(32) }, chain(true))).status, 'file-mismatch');
  assert.equal((await verify(config, file, { ...r, commitment: '00'.repeat(32) }, chain(true))).status, 'file-mismatch');
});
test('P5: a note is dated with the file: it cannot be changed, added or removed', async () => {
  const note = 'chapitre 3 « final » ∀ε';
  const noted = { ...await receipt(), note, commitment: toHex(await commit(salt, await hashFile(file), note)) };
  const status = async (r) => (await verify(config, file, r, chain(true))).status;
  assert.equal(await status(noted), 'ok');
  assert.equal(await status({ ...noted, note: note + '.' }), 'file-mismatch');
  assert.equal(await status({ ...noted, note: undefined }), 'file-mismatch');
  for (const added of ['', 'mine']) assert.equal(await status({ ...await receipt(), note: added }), 'file-mismatch');
  assert.equal(await status({ ...noted, note: 5 }), 'bad-receipt');
});
test('the guide computes the same commitments as the page', async () => {
  const dir = mkdtempSync('/tmp/verify-');
  const script = readFileSync(new URL('../VERIFY.md', import.meta.url), 'utf8').match(/```sh\n([\s\S]*?)```/)[1];
  writeFileSync(`${dir}/file`, 'a marvelous proof');
  for (const note of [undefined, 'chapitre 3 « final » ∀ε "x"\\n']) {
    writeFileSync(`${dir}/receipt.json`, JSON.stringify({ salt: toHex(salt), note }));
    const out = execFileSync('sh', ['-c', script], { cwd: dir, encoding: 'utf8' });
    assert.equal(out.slice(0, 64), toHex(await commit(salt, await hashFile(file), note)));
  }
});
test('P5: absent, malformed and RPC failure are never a success', async () => {
  assert.equal((await verify(config, file, await receipt(), chain(false))).status, 'absent');
  for (const bad of [null, {}, { salt: 'zz' }]) assert.equal((await verify(config, file, bad, chain(true))).status, 'bad-receipt');
  await assert.rejects(lookup(config, salt, async () => new Response('', { status: 500 })));
  await assert.rejects(lookup(config, salt, async () => Response.json({ string: 'garbage' })));
});
