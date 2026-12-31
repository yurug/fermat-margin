// Build site/<lang>/ from the French pages and i18n/<lang>.json, a map from each French segment to its translation.
// Usage: node scripts/translate.mjs            write every language, fail on a missing or malformed translation
//        node scripts/translate.mjs --list     print the French segments as JSON
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import config from '../site/config.js';
import { euros } from '../site/euros.js';
import { localeOf } from '../site/i18n.js';

const root = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const PAGES = ['index.html', 'financer.html'];
const BLOCK = /<(h[1-4]|p|li|ul|ol|dl|dt|dd|div|summary|label|input|button|section|pre)\b/;

// Replace each translatable piece of a page: innermost text blocks and a few attributes.
function mapSegments(html, f) {
  const visit = (part) => part.replace(/<(title|h[1-4]|p|li|dt|dd|summary|label|button|pre|span|textarea)\b([^>]*)>([\s\S]*?)<\/\1>/g, (all, tag, attrs, inner) => {
    if (BLOCK.test(inner)) return `<${tag}${attrs}>${visit(`${inner}</${tag}>`)}`;
    return /\p{L}/u.test(inner.replace(/<[^>]*>/g, '')) && !/class="name"|class="lang"|id="payer"|class="hash" href/.test(attrs + inner) ? `<${tag}${attrs}>${f(inner)}</${tag}>` : all;
  });
  return visit(html).replace(/(<meta name="description" content|aria-label)="([^"]*)"/g, (_, a, v) => `${a}="${f(v)}"`);
}

const segments = new Set();
for (const p of PAGES) mapSegments(read(`site/${p}`), (s) => { segments.add(s); return s; });
if (process.argv.includes('--list')) {
  console.log(JSON.stringify([...segments], null, 1));
  process.exit(0);
}

// Pages that exist in several languages; the others keep their address.
function localize(html, lang) {
  const council = ['de', 'es', 'it', 'pt'].includes(lang) ? lang : 'en';
  return html
    .replaceAll('PE-68-2023-REV-1/fr/pdf', `PE-68-2023-REV-1/${council}/pdf`)
    .replaceAll('https://www.kraken.com/fr/buy/xtz', 'https://www.kraken.com/buy/xtz')
    .replaceAll('https://bitvavo.com/fr', 'https://bitvavo.com/en')
    .replaceAll('https://www.coinbase.com/fr/how-to-buy/tezos', 'https://www.coinbase.com/how-to-buy/tezos')
    .replaceAll('https://github.com/yurug/fermat-margin/blob/main/VERIFIER.md', 'https://github.com/yurug/fermat-margin/blob/main/VERIFY.md')
    .replaceAll('blob/main/NOTARISER.md', 'blob/main/NOTARIZE.md');
}

const tags = (s) => (s.match(/<[^>]*>/g) ?? []).sort().join('');
const errors = [];
const french = Object.keys((await import('../site/messages/fr.js')).default);
for (const file of readdirSync(new URL('i18n/', root)).sort()) {
  const lang = file.replace('.json', '');
  const dict = JSON.parse(read(`i18n/${file}`));
  const messages = (await import(`../site/messages/${lang}.js`)).default;
  for (const k of french) if (typeof messages[k] !== typeof (await import('../site/messages/fr.js')).default[k]) errors.push(`${lang}: message ${k}`);
  for (const s of segments) {
    if (!dict[s]) errors.push(`${lang}: missing: ${s.slice(0, 80)}`);
    else if (tags(dict[s]) !== tags(s)) errors.push(`${lang}: tags differ: ${s.slice(0, 80)}`);
  }
  for (const s of Object.keys(dict)) if (!segments.has(s)) errors.push(`${lang}: unused: ${s.slice(0, 80)}`);
  if (errors.length) continue;
  if (!existsSync(new URL(`site/${lang}`, root))) mkdirSync(new URL(`site/${lang}`, root));
  for (const p of PAGES) {
    const html = localize(mapSegments(read(`site/${p}`), (s) => dict[s]), lang)
      .replace('<html lang="fr">', `<html lang="${lang}"${lang === 'ar' ? ' dir="rtl"' : ''}>`)
      .replace(/(rel="canonical" href="https:\/\/fermat-margin\.eu\/)/, `$1${lang}/`)
      .replace(' aria-current="page"', '').replace(`hreflang="${lang}">`, (m, i, all) => (all.lastIndexOf('<nav', i) >= 0 ? `hreflang="${lang}" aria-current="page">` : m))
      .replace('>Français</button>', () => `>${read(`site/${p}`).match(new RegExp(`hreflang="${lang}">([^<]+)</a>`))[1]}</button>`)
      .replace('<script src="/language.js"></script>\n', '')
      .replace(/<span data-tez="([\d.]+)">[^<]*<\/span>/g, (_, tez) => `<span data-tez="${tez}">(${euros(Number(tez), config.eurPerTez, localeOf(lang), messages.cent)})</span>`);
    writeFileSync(new URL(`site/${lang}/${p}`, root), html);
  }
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
