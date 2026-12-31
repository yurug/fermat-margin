import config from './config.js';
import { lang, t } from './i18n.js';
import { count } from './count.js';
import { showCredits } from './credits.js';
import { showEuros } from './euros.js';
import { commit, hashFile, lookup, toHex, verify } from './core.js';

const $ = (id) => document.getElementById(id);
const today = new Date().toLocaleDateString(lang, { dateStyle: 'long' });
const when = (d) => d.toLocaleString(lang, { dateStyle: 'long', timeStyle: 'long' });

function show(out, kind, ...lines) {
  out.className = `out ${kind}`;
  out.replaceChildren(...lines.map((l) => {
    const p = document.createElement('p');
    p.append(l);
    return p;
  }));
}

function link(text, href, download) {
  const a = document.createElement('a');
  a.textContent = text;
  a.href = href;
  if (download) { a.download = download; a.className = 'go'; }
  return a;
}

function picker(id, onChange) {
  const input = $(id);
  const box = input.parentElement;
  const label = box.querySelector('span');
  const empty = label.textContent;
  input.addEventListener('change', () => {
    label.textContent = input.files[0]?.name ?? empty;
    box.classList.toggle('set', input.files.length > 0);
    onChange();
  });
  for (const e of ['dragenter', 'dragover']) box.addEventListener(e, () => box.classList.add('over'));
  for (const e of ['dragleave', 'drop']) box.addEventListener(e, () => box.classList.remove('over'));
  return input;
}

// Before the contract is deployed, explain the page but keep the actions closed.
if (!config.contract) {
  for (const id of ['n-file', 'v-file', 'v-receipt']) $(id).disabled = true;
  for (const id of ['n-out', 'v-out']) show($(id), '', t.closed);
}

// The operation as TzKT, an independent index of the chain, shows it. The hash may come from a receipt: check its form.
function operationLink(hash) {
  const valid = typeof hash === 'string' && /^o[1-9A-HJ-NP-Za-km-z]{50}$/.test(hash);
  const a = valid
    ? link(t.seeOperation, `${config.explorer}/${hash}`)
    : link(t.seeRegister, `${config.explorer}/${config.contract}`);
  a.target = '_blank'; // leaving the page would lose the receipt and the chosen files
  a.rel = 'noopener';
  return a;
}

function fingerprint(hex) {
  const span = document.createElement('span');
  span.className = 'hash';
  span.textContent = hex;
  return span;
}

function noteLine(note) {
  const line = document.createDocumentFragment();
  const text = document.createElement('bdi'); // the note may be in a language of another direction
  text.className = 'noted';
  text.textContent = note;
  line.append(`${t.note} `, text);
  return line;
}

async function busy(button, out, message, action) {
  button.disabled = true;
  inMargin(null);
  show(out, '', message);
  try {
    await action();
  } catch (e) {
    console.error(e);
    show(out, 'bad', e.userMessage ?? t.network);
  }
  button.disabled = false;
}

const failure = (userMessage) => Object.assign(new Error(userMessage), { userMessage });

showEuros();
count(`home:${document.documentElement.lang}`);

// Without credits, say so before the user picks a file.
showCredits($('credits')).then((c) => {
  if (c?.entries !== 0 || !config.contract) return;
  $('n-file').disabled = true;
  show($('n-out'), 'bad', t.noCredits, link(t.give, 'financer.html'));
});

// Live demonstration: count how much of the fingerprint one edit changes.
let first;
async function demo() {
  const hash = toHex(await hashFile(new Blob([$('d-text').value])));
  $('d-hash').textContent = hash;
  $('d-entry').textContent = `${hash.slice(0, 10)}…`;
  first ??= hash;
  const changed = [...hash].filter((c, i) => c !== first[i]).length;
  $('d-diff').textContent = changed
    ? t.changed(changed)
    : t.unchanged;
}
$('d-day').textContent = new Date().toLocaleDateString(lang);
$('d-text').addEventListener('input', demo);
demo();
inMargin(null);

// Tabs
const tabs = [$('tab-notarize'), $('tab-verify')];
function select(tab) {
  for (const t of tabs) {
    t.setAttribute('aria-selected', String(t === tab));
    t.tabIndex = t === tab ? 0 : -1;
    $(t.getAttribute('aria-controls')).hidden = t !== tab;
  }
  inMargin(null);
}
for (const t of tabs) {
  t.addEventListener('click', () => select(t));
  t.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const other = tabs.find((x) => x !== t);
    select(other);
    other.focus();
  });
}

// The proven date is written in the margin. Until then, today's date stands there, faint.
function inMargin(date) {
  const stamp = $('margin-date');
  stamp.classList.toggle('ghost', !date);
  stamp.textContent = date ? date.toLocaleString(lang, { dateStyle: 'long', timeStyle: 'short' }) : today;
}

// Ask the relay, then read the date on chain: the relay is not trusted.
async function inscribe(commitment) {
  const res = await fetch(config.relay, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ commitment: toHex(commitment) }),
  });
  if (res.status === 429) throw failure(t.limit);
  const { operation = null } = await res.json();
  const date = await lookup(config, commitment);
  if (!date) throw new Error(`Not recorded (relay: ${res.status})`);
  return { date, operation };
}

// The relay records a commitment only once, so repeating is safe.
async function persist(action, attempts = 4) {
  for (let n = 1; ; n++) {
    try { return await action(); } catch (e) {
      if (e.userMessage) throw e;
      if (n === attempts) throw failure(t.resume);
      console.warn(`Attempt ${n} failed:`, e);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

// One salt per chosen file and note: after a network failure, a new attempt finds the same entry again.
let salt;
const restart = () => { salt = null; $('n-go').disabled = !nFile.files[0]; $('n-out').replaceChildren(); inMargin(null); };
const nFile = picker('n-file', restart);
$('n-note').addEventListener('input', restart);

$('n-go').addEventListener('click', () => busy($('n-go'), $('n-out'), t.recording, async () => {
  const file = nFile.files[0];
  const s = (salt ??= crypto.getRandomValues(new Uint8Array(32)));
  const note = $('n-note').value.trim() || undefined; // left out of the receipt when empty
  const fileHash = await hashFile(file);
  const commitment = await commit(s, fileHash, note);
  const { date, operation } = await persist(() => inscribe(commitment));

  const receipt = {
    version: note ? 2 : 1, file: file.name, note, sha256: toHex(fileHash), salt: toHex(s), commitment: toHex(commitment),
    date: date.toISOString(), network: config.network, contract: config.contract, operation,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' }));
  const download = link(t.download, url, `${file.name}.recu.json`);
  inMargin(date);
  show($('n-out'), 'ok', t.notarized(when(date)),
    t.keep,
    download, t.published, fingerprint(receipt.commitment),
    operationLink(operation));
  download.click();
}));

const ready = () => { $('v-go').disabled = !(vFile.files[0] && vReceipt.files[0]); $('v-out').replaceChildren(); inMargin(null); };
const vFile = picker('v-file', ready);
const vReceipt = picker('v-receipt', ready);

const PROBLEMS = {
  'bad-receipt': t.badReceipt,
  'other-contract': t.otherContract,
  'file-mismatch': t.mismatch,
  absent: t.absent,
};

$('v-go').addEventListener('click', () => busy($('v-go'), $('v-out'), t.checking, async () => {
  const receipt = await vReceipt.files[0].text().then(JSON.parse).catch(() => null);
  const r = await verify(config, vFile.files[0], receipt);
  if (r.status !== 'ok') return show($('v-out'), 'bad', PROBLEMS[r.status]);
  inMargin(r.date);
  count('verified');
  show($('v-out'), 'ok', t.valid(when(r.date)),
    ...(receipt.note ? [noteLine(receipt.note)] : []),
    t.source,
    operationLink(receipt.operation));
}));

// A file chosen while the scripts were loading counts too.
for (const input of [nFile, vFile, vReceipt]) if (input.files.length) input.dispatchEvent(new Event('change'));
