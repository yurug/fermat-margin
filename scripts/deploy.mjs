// Originate the contract. Usage: RPC=... KEY_FILE=... node scripts/deploy.mjs
import { readFileSync } from 'node:fs';
import { TezosToolkit } from '@taquito/taquito';
import { InMemorySigner } from '@taquito/signer';

const { RPC, KEY_FILE } = process.env;
const tezos = new TezosToolkit(RPC);
tezos.setProvider({ signer: new InMemorySigner(readFileSync(KEY_FILE, 'utf8').trim()) });
const code = readFileSync(new URL('../contract/notary.mich', import.meta.url), 'utf8')
  .replace(/#.*$/gm, '');
const op = await tezos.contract.originate({
  code, init: [], fee: 15000, gasLimit: 20000, storageLimit: 1000,
});
const script = `${RPC}/chains/main/blocks/head/context/contracts/${op.contractAddress}/storage`;
for (let i = 0; i < 40; i++) {
  const res = await fetch(script);
  if (res.ok) {
    console.log(JSON.stringify({ contract: op.contractAddress, bigMap: (await res.json()).int, operation: op.hash }));
    process.exit(0);
  }
  await new Promise((r) => setTimeout(r, 1000));
}
throw new Error(`Not included after 40 s: ${op.hash}`);
