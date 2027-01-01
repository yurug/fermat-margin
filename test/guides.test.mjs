// The guides name the same contract, node and relay as the site, and both languages give the same commands.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import config from '../site/config.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const commands = (p) => read(p).match(/```sh\n[\s\S]*?```/g).map((c) => c.replace(/#.*/g, '').replace('these.pdf', 'thesis.pdf'));
test('the guides match the site and each other', () => {
  const en = read('NOTARIZE.md');
  for (const v of [`contract=${config.contract}\n`, `bigmap=${config.bigMap}\n`, `rpc=${config.rpc}\n`, config.relay, config.network]) assert.ok(en.includes(v), v);
  assert.deepEqual(commands('NOTARISER.md'), commands('NOTARIZE.md'));
});
test('every page links to the contract that verification trusts', () => {
  const links = read('site/index.html').match(/etherlink\.tzkt\.io\/KT1\w+/g);
  assert.deepEqual(new Set(links), new Set([`etherlink.tzkt.io/${config.contract}`]));
});
