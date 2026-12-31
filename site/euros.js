// Euro value of amounts in tez, at the current rate or, failing that, at the dated one in config.js.
import config from './config.js';
import { lang, t } from './i18n.js';

// lang and cent are parameters because scripts/translate.mjs uses this function for every language.
export function euros(tez, rate, l = lang, cent = t.cent) {
  const value = tez * rate;
  if (value < 0.01) return `${(value * 100).toLocaleString(l, { maximumSignificantDigits: 1 })}\u00a0${cent}`;
  const digits = value >= 100 ? 0 : 2;
  return value.toLocaleString(l, { style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: digits });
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
