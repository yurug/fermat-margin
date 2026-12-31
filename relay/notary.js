import { lookup, fromHex, isHex32 } from '../site/core.js';

const MAX_WAITING = 20;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Returns notarize(commitment, ip) -> { status, body }. Calls run one at a time.
export function createNotary({ env, tezos, storage, now = Date.now, wait = sleep }) {
  const config = { rpc: env.RPC, bigMap: env.BIG_MAP };
  let queue = Promise.resolve();
  let waiting = 0;
  let hits = { hour: 0, byIp: new Map() }; // memory only: IPs are never stored

  async function run(commitment) {
    const bytes = fromHex(commitment);
    if (await lookup(config, bytes)) return { status: 200, body: { operation: null } };

    const day = new Date(now()).toISOString().slice(0, 10);
    const saved = await storage.get('day');
    const count = saved?.day === day ? saved.count : 0;
    if (count >= Number(env.DAILY_LIMIT)) return { status: 429, body: { error: 'daily-limit' } };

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

  // Refuse before queueing: a flood must not delay other users.
  function refuse(ip) {
    const hour = Math.floor(now() / 3_600_000);
    if (hits.hour !== hour) hits = { hour, byIp: new Map() };
    const n = hits.byIp.get(ip) ?? 0;
    if (n >= Number(env.HOURLY_PER_IP)) return { status: 429, body: { error: 'ip-limit' } };
    if (waiting >= MAX_WAITING) return { status: 503, body: { error: 'busy' } };
    hits.byIp.set(ip, n + 1);
    return null;
  }

  return async (commitment, ip) => {
    const refusal = refuse(ip);
    if (refusal) return refusal;
    waiting++;
    const result = queue.then(() => run(commitment)).catch((e) => {
      console.error('notarize failed:', e?.message);
      return { status: 502, body: { error: 'chain-error' } };
    }).finally(() => { waiting--; });
    queue = result;
    return result;
  };
}

export async function handle(request, env, notarize, ip = 'local', count = () => false) {
  // ORIGIN is a comma-separated list; browsers expect the single one that matches.
  const allowed = env.ORIGIN.split(',');
  const origin = request.headers.get('origin');
  const headers = {
    Vary: 'Origin',
    'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST',
  };
  const reply = (status, body) => Response.json(body, { status, headers });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply(405, { error: 'method' });
  const body = await request.json().catch(() => null);
  if (body?.count !== undefined) return reply(allowed.includes(origin) && count(body.count) ? 200 : 400, {});
  if (!isHex32(body?.commitment)) return reply(400, { error: 'bad-commitment' });
  const r = await notarize(body.commitment, ip);
  if (r.body.operation && r.status === 200) count('notarized');
  return reply(r.status, r.body);
}
