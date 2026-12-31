// Euro value of amounts in tez, at the current rate or, failing that, at the dated one in config.js.
import config from './config.js';

const format = (n, digits) => n.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function euros(tez, rate) {
  const value = tez * rate;
  if (value >= 100) return `${format(value, 0)}\u00a0€`;
  if (value >= 0.01) return `${format(value, 2)}\u00a0€`;
  return `${(value * 100).toLocaleString('fr-FR', { maximumSignificantDigits: 1 })}\u00a0centime`;
}

export async function rate(fetchFn = fetch) {
  try {
    const res = await fetchFn(config.quotes);
    const { eur } = await res.json();
    if (res.ok && Number.isFinite(eur) && eur > 0) return { eur, live: true };
    throw new Error(`No quote (${res.status})`);
  } catch (e) {
    console.warn(e);
    return { eur: config.eurPerTez, live: false };
  }
}

// <span data-tez="0.4"> becomes "(0,08 €)".
export async function showEuros() {
  const r = await rate();
  for (const e of document.querySelectorAll('[data-tez]')) e.textContent = `(${euros(Number(e.dataset.tez), r.eur)})`;
  return r;
}
