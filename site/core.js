// Pure logic: no DOM. Runs in the browser and in Node tests.
import { blake2b } from './vendor/blake2b.js';

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const sha256 = async (b) => new Uint8Array(await crypto.subtle.digest('SHA-256', b));
const concat = (...a) => Uint8Array.from(a.flatMap((x) => [...x]));

export const toHex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
export const isHex32 = (s) => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);
export const fromHex = (s) => Uint8Array.from(s.match(/../g), (x) => parseInt(x, 16));

export const hashFile = async (file) => sha256(await file.arrayBuffer());
// A note, if there is one, is dated with the file: changing, adding or removing it changes the commitment.
export const commit = async (salt, fileHash, note) =>
  sha256(concat(salt, fileHash, note === undefined ? [] : await sha256(new TextEncoder().encode(note))));

async function base58check(bytes) {
  const full = concat(bytes, (await sha256(await sha256(bytes))).slice(0, 4));
  let n = BigInt('0x' + toHex(full));
  let out = '';
  for (; n > 0n; n /= 58n) out = B58[Number(n % 58n)] + out;
  return out;
}

// big_map key hash: base58check("expr", blake2b(PACK commitment))
export const keyHash = async (commitment) =>
  base58check(concat([13, 44, 64, 27],
    blake2b(concat([5, 10, 0, 0, 0, 32], commitment), { dkLen: 32 })));

// Date recorded on chain, or null if the commitment is absent.
export async function lookup(config, commitment, fetchFn = fetch) {
  const url = `${config.rpc}/chains/main/blocks/head/context/big_maps/${config.bigMap}/${await keyHash(commitment)}`;
  const res = await fetchFn(url, { cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`RPC ${res.status}`);
  const value = await res.json();
  if (value.int !== undefined) return new Date(Number(value.int) * 1000);
  const date = new Date(value.string);
  if (Number.isNaN(date.getTime())) throw new Error('RPC: unexpected value');
  return date;
}

// status: 'ok' | 'bad-receipt' | 'other-contract' | 'file-mismatch' | 'absent'
export async function verify(config, file, receipt, fetchFn = fetch) {
  if (!receipt || !isHex32(receipt.salt) || !['undefined', 'string'].includes(typeof receipt.note)) return { status: 'bad-receipt' };
  if (receipt.contract !== config.contract || receipt.network !== config.network)
    return { status: 'other-contract' };
  const fileHash = await hashFile(file);
  const commitment = await commit(fromHex(receipt.salt), fileHash, receipt.note);
  if (toHex(commitment) !== receipt.commitment) return { status: 'file-mismatch' };
  const date = await lookup(config, commitment, fetchFn);
  return date ? { status: 'ok', date } : { status: 'absent' };
}
