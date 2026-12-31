// What the service account still holds, and how many entries it can pay.
import config from './config.js';
import { euros, rate } from './euros.js';
import { lang, t } from './i18n.js';

export async function credits(fetchFn = fetch) {
  const res = await fetchFn(`${config.rpc}/chains/main/blocks/head/context/contracts/${config.payer}/balance`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`RPC ${res.status}`);
  const mutez = Number(await res.json());
  if (!Number.isFinite(mutez)) throw new Error('RPC: unexpected balance');
  return { tez: mutez / 1e6, entries: Math.floor(mutez / config.entryCost) };
}

const number = (n, digits = 0) => n.toLocaleString(lang, { maximumFractionDigits: digits });

// Fill the "credits" sentence of a page. Returns the credits, or null if the network does not answer.
export async function showCredits(element) {
  try {
    const [c, r] = await Promise.all([credits(), rate()]);
    element.textContent = c.entries
      ? t.credits(`${number(c.tez, 1)} tez (${euros(c.tez, r.eur)})`, number(c.entries))
      : t.empty;
    return c;
  } catch (e) {
    console.warn(e);
    element.textContent = t.noBalance;
    return null;
  }
}
