// Full journey in Chrome: real page, real relay, real contract on a local Etherlink sandbox.
// Usage: SANDBOX=http://localhost:18545/tezlink KEY_FILE=... CONTRACT=KT1... BIG_MAP=0 node test/e2e.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import config from '../site/config.js';

const { SANDBOX, CONTRACT, BIG_MAP, PAYER, SHOTS } = process.env;
const LANGS = readdirSync('i18n').map((f) => f.replace('.json', ''));
const dir = mkdtempSync(`${tmpdir()}/fm-e2e-`);
const relay = spawn('node', ['relay/dist/server.cjs'], { stdio: 'inherit', env: { ...process.env, PORT: '18080', L1_RPC: '', RPC: SANDBOX, ORIGIN: 'https://site.test', STATE_FILE: `${dir}/state.json` } });
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await (await browser.newContext({ acceptDownloads: true, locale: 'fr-FR', viewport: { width: 1100, height: 900 } })).newPage();
  const errors = [], sent = [];
  let rpcDown = false, dropReads = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const forward = (base, prefix) => async (route) => {
    if (rpcDown) return route.abort();
    if (dropReads && route.request().url().includes('/big_maps/')) { dropReads--; return route.abort(); }
    const r = route.request();
    if (r.method() === 'POST') sent.push(r.postData());
    const res = await fetch(base + r.url().slice(prefix.length), { method: r.method(), body: r.postData() ?? undefined, headers: { 'Content-Type': 'application/json' } });
    await route.fulfill({ status: res.status, body: await res.text(), headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } });
  };
  await page.route(`${config.rpc}/**`, forward(SANDBOX, config.rpc));
  await page.route(`${config.relay}**`, forward('http://localhost:18080/', config.relay));
  const serve = (route) => {
    const path = new URL(route.request().url()).pathname.replace(/\/$/, '/index.html');
    let body = readFileSync(`site${path}`, path.endsWith('.woff2') ? undefined : 'utf8');
    if (path === '/config.js' && PAYER) body = body.replace(/payer: '.*?'/, `payer: '${PAYER}'`);
    if (path === '/config.js') body = body.replace(/contract: '.*'/, `contract: '${CONTRACT}'`).replace(/bigMap: '.*'/, `bigMap: '${BIG_MAP}'`);
    route.fulfill({ body, contentType: { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2' }[path.split('.').pop()] });
  };
  await page.route('https://site.test/**', serve);

  const quote = (r) => r.fulfill({ json: { eur: 0.25 }, headers: { 'Access-Control-Allow-Origin': '*' } });
  await page.route(config.quotes, quote);
  await page.goto('https://site.test/');
  await page.waitForFunction(() => document.getElementById('d-hash').textContent.length === 64);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/home.png`, fullPage: true });
  await page.fill('#d-text', 'Il existe une infinité de nombres premiers !');
  await page.locator('#d-diff', { hasText: 'Caractères changés' }).waitFor();

  // The balance is read on chain; the help page works and copies the address.
  await page.locator('#credits', { hasText: /Il reste|caisse est vide/ }).waitFor({ state: 'attached' });
  const help = await page.context().newPage();
  help.on('pageerror', (e) => errors.push(e.message));
  help.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await help.route('https://site.test/**', serve);
  await help.route(`${config.rpc}/**`, (r) => r.fulfill({ json: '29792700', headers: { 'Access-Control-Allow-Origin': '*' } }));
  await help.route(`${config.quotes}`, quote);
  await help.goto('https://site.test/financer.html');
  await help.locator('#credits', { hasText: /29,8 tez.*31\s360/ }).waitFor();
  await help.locator('#rate', { hasText: '0,25' }).waitFor();
  await help.locator('[data-tez="0.4"]', { hasText: '0,10' }).waitFor();
  await help.click('#copy');
  await help.locator('#copy', { hasText: /copi/ }).waitFor();
  assert.equal(await help.textContent('#payer'), config.payer);
  if (SHOTS) await help.screenshot({ path: `${SHOTS}/financer.png`, fullPage: true });
  await help.setViewportSize({ width: 375, height: 800 });
  assert.ok(await help.evaluate(() => document.documentElement.scrollWidth <= 375), 'horizontal scroll on mobile (help)');
  if (SHOTS) await help.screenshot({ path: `${SHOTS}/financer-mobile.png`, fullPage: true });
  // Every language: no error, texts filled by the scripts, no horizontal scroll, direction set.
  for (const lang of LANGS) {
    for (const p of ['', 'financer.html']) {
      await help.goto(`https://site.test/${lang}/${p}`);
      await help.locator('#credits', { hasText: /29[.,٫]8/ }).waitFor({ state: 'attached' });
      assert.equal(await help.getAttribute('html', 'lang'), lang);
      assert.ok(await help.evaluate(() => document.documentElement.scrollWidth <= 375), `horizontal scroll: ${lang}/${p}`);
      if (SHOTS) { await help.setViewportSize({ width: 1100, height: 900 }); await help.screenshot({ path: `${SHOTS}/lang-${lang}-${p ? 'give' : 'home'}.png`, fullPage: true }); await help.setViewportSize({ width: 375, height: 800 }); }
    }
  }
  await help.close();

  // A first visit goes to the browser's language; a choice of French is respected.
  const de = await (await browser.newContext({ locale: 'de-AT' })).newPage();
  await de.route('https://site.test/**', serve);
  const counted = [];
  await de.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false })); // robots are not counted
  await de.route(/^https:\/\/(?!site\.test)/, (r) => { if (r.request().method() === 'POST') counted.push(r.request().postData()); return r.abort(); });
  await de.goto('https://site.test/#signer');
  await de.waitForURL('https://site.test/de/#signer');
  await de.click('.lang');
  await de.click('.langs a[hreflang=fr]');
  await de.waitForURL('https://site.test/?fr');
  assert.equal(await de.getAttribute('html', 'lang'), 'fr');
  await de.waitForTimeout(500);
  assert.deepEqual(counted, ['{"count":"home:de"}', '{"count":"home:fr"}']); // P11: the redirected visit counts once
  await de.context().close();
  const nl = await (await browser.newContext({ locale: 'nl-NL' })).newPage();
  await nl.route('https://site.test/**', serve);
  await nl.route(/^https:\/\/(?!site\.test)/, (r) => r.abort());
  await nl.goto('https://site.test/');
  await nl.waitForURL('https://site.test/en/');
  await nl.context().close();
  await page.click('#credits-faq summary');
  if (SHOTS) await page.locator('#credits-faq').screenshot({ path: `${SHOTS}/faq.png` });

  const secret = 'SECRET lemma ' + Date.now();
  writeFileSync(`${dir}/preuve secrète.tex`, secret);
  writeFileSync(`${dir}/changed.tex`, secret + '.');
  await page.setInputFiles('#n-file', `${dir}/preuve secrète.tex`);
  const note = 'chapitre 3 « final » <b>∀ε</b>';
  await page.fill('#n-note', note);
  dropReads = 1; // the network fails right after the entry: the receipt must not be lost
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('#n-go')]);
  assert.equal(download.suggestedFilename(), 'preuve secrète.tex.recu.json');
  await download.saveAs(`${dir}/recu.json`);
  const receipt = JSON.parse(readFileSync(`${dir}/recu.json`, 'utf8'));

  assert.deepEqual([receipt.version, receipt.note], [2, note]);

  await page.locator('#margin-date:not(.ghost)', { hasText: String(new Date().getFullYear()) }).waitFor();
  if (SHOTS) await page.waitForTimeout(800); // end of the margin animation
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/notarized.png` });

  // The dropped read above makes the relay answer without an operation: the link falls back to the contract.
  const target = (out) => page.locator(`${out} a[target=_blank]`).getAttribute('href');
  assert.equal(await target('#n-out'), `${config.explorer}/${receipt.operation ?? CONTRACT}`);

  // P3: only the commitment left the page
  const only = JSON.stringify({ commitment: receipt.commitment });
  assert.deepEqual(sent, [only, only]);
  assert.equal(errors.splice(0).filter((e) => !e.includes('ERR_FAILED')).length, 0); // the dropped read

  relay.kill(); // P6: verification does not need the relay
  await page.click('#tab-verify');
  const check = async (file, rec, expected) => {
    await page.setInputFiles('#v-file', file);
    await page.setInputFiles('#v-receipt', rec);
    await page.click('#v-go');
    await page.locator('#v-out', { hasText: expected }).waitFor({ timeout: 8000 });
  };
  await check(`${dir}/preuve secrète.tex`, `${dir}/recu.json`, 'Preuve valide');
  assert.equal(await page.textContent('#v-out .noted'), note);
  const op = 'oo8RXGZyKMCEfNn2w2Bjat6LMBhEhzyMTGEpLDXTzGaijqJ8wGb';
  for (const [operation, end] of [[op, op], ['../evil', CONTRACT]]) {
    writeFileSync(`${dir}/op.json`, JSON.stringify({ ...receipt, operation }));
    await check(`${dir}/preuve secrète.tex`, `${dir}/op.json`, 'Preuve valide');
    assert.equal(await target('#v-out'), `${config.explorer}/${end}`);
  }
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/done.png` });
  assert.deepEqual(errors, []);
  writeFileSync(`${dir}/forged.json`, JSON.stringify({ ...receipt, note: 'autre' }));
  await check(`${dir}/preuve secrète.tex`, `${dir}/forged.json`, 'ne correspondent pas');
  await check(`${dir}/changed.tex`, `${dir}/recu.json`, 'ne correspondent pas');
  await check(`${dir}/changed.tex`, `${dir}/changed.tex`, 'illisible');
  rpcDown = true;
  await check(`${dir}/preuve secrète.tex`, `${dir}/recu.json`, 'réseau ne répond pas');
  await page.setViewportSize({ width: 375, height: 800 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 375), 'horizontal scroll on mobile');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/mobile.png`, fullPage: true });
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.emulateMedia({ colorScheme: 'dark' });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/dark.png` });
  console.log('e2e ok');
} finally {
  relay.kill();
  await browser.close();
}
