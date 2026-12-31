// Relay: signs and pays for notarize(commitment). It never sees a file and logs no IP.
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { TezosToolkit } from '@taquito/taquito';
import { InMemorySigner } from '@taquito/signer';
import { topUp } from './topup.js';
import { createNotary, handle } from './notary.js';
import { createCounts } from './counts.js';

const env = { PORT: '8080', FEE_MUTEZ: '8000', HOURLY_PER_IP: '20', DAILY_LIMIT: '500', COUNTS_FILE: '', L1_RPC: 'https://rpc.tzkt.io/mainnet', ...process.env };
for (const k of ['RPC', 'CONTRACT', 'BIG_MAP', 'ORIGIN', 'KEY_FILE', 'STATE_FILE'])
  if (!env[k]) throw new Error(`Missing ${k}`);

const tezos = new TezosToolkit(env.RPC);
tezos.setProvider({ signer: new InMemorySigner(readFileSync(env.KEY_FILE, 'utf8').trim()) });

// The daily counter survives restarts.
const storage = {
  async get(k) {
    try { return JSON.parse(readFileSync(env.STATE_FILE, 'utf8'))[k]; }
    catch (e) { if (e.code === 'ENOENT') return undefined; throw e; }
  },
  async put(k, v) {
    writeFileSync(env.STATE_FILE + '.tmp', JSON.stringify({ [k]: v }));
    renameSync(env.STATE_FILE + '.tmp', env.STATE_FILE);
  },
};
const notarize = createNotary({ env, tezos, storage });
const counts = env.COUNTS_FILE ? createCounts(env.COUNTS_FILE) : null;
if (counts) setInterval(() => { try { counts.save(); } catch (e) { console.error('counts not saved:', e?.message); } }, 5000);

createServer(async (req, res) => {
  try {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 200) { res.writeHead(413, { Connection: 'close' }).end(); return; }
    }
    // Caddy appends the real client address last.
    const ip = (req.headers['x-forwarded-for'] ?? 'local').split(',').at(-1).trim();
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const out = await handle(new Request('http://relay/', { method: req.method, headers: { origin: req.headers.origin ?? '' }, body: hasBody ? body : undefined }), env, notarize, ip, counts?.add);
    res.writeHead(out.status, Object.fromEntries(out.headers)).end(await out.text());
  } catch (e) {
    console.error('request failed:', e?.message);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
}).listen(Number(env.PORT), () => console.log(`relay on :${env.PORT}, contract ${env.CONTRACT}`));

// Gifts arrive on Tezos layer 1: make them usable. Set L1_RPC empty to turn this off.
if (env.L1_RPC) {
  const l1 = new TezosToolkit(env.L1_RPC);
  l1.setProvider({ signer: tezos.signer });
  let moving = false;
  const move = async () => {
    if (moving) return;
    moving = true;
    try {
      const hash = await topUp(l1);
      if (hash) console.log('gifts moved to Etherlink:', hash);
    } catch (e) { console.error('top-up failed:', e?.message); }
    moving = false;
  };
  move();
  setInterval(move, 3_600_000);
}
