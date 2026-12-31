// Move gifts to Etherlink by hand. Usage: KEY_FILE=... node scripts/topup.mjs [max-mutez]
import { readFileSync } from 'node:fs';
import { TezosToolkit } from '@taquito/taquito';
import { InMemorySigner } from '@taquito/signer';
import { topUp } from '../relay/topup.js';

const l1 = new TezosToolkit(process.env.L1_RPC ?? 'https://rpc.tzkt.io/mainnet');
l1.setProvider({ signer: new InMemorySigner(readFileSync(process.env.KEY_FILE, 'utf8').trim()) });
console.log(await topUp(l1, Number(process.argv[2] ?? Infinity)));
