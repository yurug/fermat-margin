import { lookup, fromHex, isHex32 } from '../site/core.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Returns notarize(commitment, ip) -> { status, body }. Calls run one at a time.
export function createNotary({ env, tezos, storage, now = Date.now, wait = sleep }) {
  const config = { rpc: env.RPC, bigMap: env.BIG_MAP };
  let queue = Promise.resolve();
  let hits = { hour: 0, byIp: new Map() }; // memory only: IPs are never stored

  async function run(commitment, ip) {
    const bytes = fromHex(commitment);
    if (await lookup(config, bytes)) return { status: 200, body: { operation: null } };

    const hour = Math.floor(now() / 3_600_000);
    if (hits.hour !== hour) hits = { hour, byIp: new Map() };
    const n = (hits.byIp.get(ip) ?? 0) + 1;
    if (n > Number(env.HOURLY_PER_IP)) return { status: 429, body: { error: 'ip-limit' } };

    const day = new Date(now()).toISOString().slice(0, 10);
    const saved = await storage.get('day');
    const count = saved?.day === day ? saved.count : 0;
    if (count >= Number(env.DAILY_LIMIT)) return { status: 429, body: { error: 'daily-limit' } };

    hits.byIp.set(ip, n);
    await storage.put('day', { day, count: count + 1 });

    const op = await tezos.contract.transfer({
      to: env.CONTRACT,
      amount: 0,
      // Explicit: simulation is partial on Etherlink, so estimates are unreliable.
      fee: Number(env.FEE_MUTEZ), gasLimit: 10_000, storageLimit: 500,
      parameter: { entrypoint: 'notarize', value: { bytes: commitment } },
    });
    for (let i = 0; i < 30; i++) {
      if (await lookup(config, bytes)) return { status: 200, body: { operation: op.hash } };
      await wait(700);
    }
    return { status: 504, body: { error: 'not-included', operation: op.hash } };
  }

  return (commitment, ip) => {
    const result = queue.then(() => run(commitment, ip)).catch((e) => {
      console.error('notarize failed:', e?.message);
      return { status: 502, body: { error: 'chain-error' } };
    });
    queue = result;
    return result;
  };
}

export async function handle(request, env, notarize, ip = 'local') {
  const headers = {
    'Access-Control-Allow-Origin': env.ORIGIN,
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST',
  };
  const reply = (status, body) => Response.json(body, { status, headers });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply(405, { error: 'method' });
  const body = await request.json().catch(() => null);
  if (!isHex32(body?.commitment)) return reply(400, { error: 'bad-commitment' });
  const r = await notarize(body.commitment, ip);
  return reply(r.status, r.body);
}
