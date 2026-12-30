// Runs the real contract in octez-client mockup mode. Needs OCTEZ_CLIENT.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

const bin = process.env.OCTEZ_CLIENT;
const A = '0x' + 'aa'.repeat(32);
const B = '0x' + 'bb'.repeat(32);
const T = '2026-01-01T00:00:00Z';
const run = (storage, input) => {
  try {
    return execFileSync(bin, ['--protocol', 'PsUshuai9QapM5TGj1JpuVGkdxz5GykdnEvS6Rh8SUVrARvZLCY',
      '--mode', 'mockup', '--base-dir', mkdtempSync(`${tmpdir()}/fm-`), 'run', 'script', 'contract/notary.mich',
      'on', 'storage', storage, 'and', 'input', input, '--now', '2027-01-01T00:00:00Z'], { encoding: 'utf8', stdio: 'pipe' });
  } catch (e) { return String(e.stdout) + String(e.stderr); }
};
const opts = { skip: bin ? false : 'OCTEZ_CLIENT not set' };

test('P1: a new commitment is recorded at the block time', opts, () => {
  assert.match(run('{}', A), new RegExp(`Set map\\(\\d+\\)\\[${A}\\] to (1798761600|"2027-01-01T00:00:00Z")`));
});
test('P1: an existing entry is kept, others can be added', opts, () => {
  assert.match(run(`{ Elt ${A} "${T}" }`, A), /ALREADY_NOTARIZED/);
  assert.doesNotMatch(run(`{ Elt ${A} "${T}" }`, B), /ALREADY_NOTARIZED|BAD_LENGTH|[Ee]rror/);
});
test('P2: only 32 bytes are accepted', opts, () => {
  for (const bad of ['0x', '0x' + 'aa'.repeat(31), '0x' + 'aa'.repeat(33)]) assert.match(run('{}', bad), /BAD_LENGTH/);
});
