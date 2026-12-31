// Gifts arrive on Tezos layer 1. Move them to the same address on Etherlink, where entries are paid.
import { b58DecodeAndCheckPrefix } from '@taquito/utils';

// Published at https://docs.etherlink.com/evm/bridging/bridging-tezos/
const BRIDGE = 'KT1Wj8SUGmnEPFqyahHAcjcNQwe6YGhEXJb5';
const ROLLUP = 'sr1Ghq66tYK9y3r8CC1Tf8i8m5nxh8nTvZEf';
const RESERVE = 200_000; // mutez kept on layer 1 for fees
const MINIMUM = 1_000_000; // mutez; smaller gifts wait for the next ones

// Version 1, then RLP [[1, contract], []]. The contract is an implicit tz1 account: 00 00 <key hash>.
export function routing(address) {
  const [hash, prefix] = b58DecodeAndCheckPrefix(address);
  if (prefix !== 'tz1') throw new Error('Only tz1 addresses are supported');
  return '01dad801960000' + Buffer.from(hash).toString('hex') + 'c0';
}

// Returns the operation hash, or null if there is too little to move.
export async function topUp(l1, max = Infinity) {
  const address = await l1.signer.publicKeyHash();
  const balance = (await l1.tz.getBalance(address)).toNumber();
  const amount = Math.min(balance - RESERVE, max);
  if (amount < MINIMUM) return null;
  const op = await l1.contract.transfer({
    to: BRIDGE, amount, mutez: true,
    fee: 5000, gasLimit: 20_000, storageLimit: 500, // explicit: simulating with the default limits is refused
    parameter: {
      entrypoint: 'deposit',
      value: { prim: 'Pair', args: [{ string: ROLLUP }, { bytes: routing(address) }] },
    },
  });
  await op.confirmation(1);
  if (op.status !== 'applied') throw new Error(`Deposit ${op.hash}: ${op.status}`);
  return op.hash;
}
