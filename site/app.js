import config from './config.js';
import { showCredits } from './credits.js';
import { showEuros } from './euros.js';
import { commit, hashFile, lookup, toHex, verify } from './core.js';

const $ = (id) => document.getElementById(id);
const when = (d) => d.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'long' });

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
  for (const id of ['n-out', 'v-out']) show($(id), '', 'Le service n’est pas encore ouvert. Revenez bientôt.');
}

// The operation as TzKT, an independent index of the chain, shows it. The hash may come from a receipt: check its form.
function operationLink(hash) {
  const valid = typeof hash === 'string' && /^o[1-9A-HJ-NP-Za-km-z]{50}$/.test(hash);
  const a = valid
    ? link('Voir l’opération sur TzKT, un explorateur public de la blockchain', `${config.explorer}/${hash}`)
    : link('Voir le registre sur TzKT, un explorateur public de la blockchain', `${config.explorer}/${config.contract}`);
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

async function busy(button, out, message, action) {
  button.disabled = true;
  inMargin(null);
  show(out, '', message);
  try {
    await action();
  } catch (e) {
    console.error(e);
    show(out, 'bad', e.userMessage ?? 'Le réseau ne répond pas. Réessayez dans un instant.');
  }
  button.disabled = false;
}

const failure = (userMessage) => Object.assign(new Error(userMessage), { userMessage });

showEuros();

// Without credits, say so before the user picks a file.
showCredits($('credits')).then((c) => {
  if (c?.entries !== 0 || !config.contract) return;
  $('n-file').disabled = true;
  show($('n-out'), 'bad', 'La caisse du service est vide : il ne peut plus payer d’inscription.', link('Faire un don', 'financer.html'));
});

// Live demonstration: count how much of the fingerprint one edit changes.
let first;
async function demo() {
  const hash = toHex(await hashFile(new Blob([$('d-text').value])));
  $('d-hash').textContent = hash;
  first ??= hash;
  const changed = [...hash].filter((c, i) => c !== first[i]).length;
  $('d-diff').textContent = changed
    ? `${changed} caractères sur 64 ont changé.`
    : 'Voici l’empreinte de cette phrase.';
}
$('d-text').addEventListener('input', demo);
demo();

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

// The proven date is written in the margin.
function inMargin(date) {
  $('margin-date').hidden = !date;
  $('margin-quote').hidden = Boolean(date);
  if (date) $('margin-date').textContent = date.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
}

// Ask the relay, then read the date on chain: the relay is not trusted.
async function inscribe(commitment) {
  const res = await fetch(config.relay, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ commitment: toHex(commitment) }),
  });
  if (res.status === 429) throw failure('Limite d’utilisation atteinte. Réessayez plus tard.');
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
      if (n === attempts) throw failure('Le réseau ne répond pas. Laissez cette page ouverte et cliquez de nouveau : votre inscription sera reprise là où elle en était.');
      console.warn(`Attempt ${n} failed:`, e);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

// One salt per chosen file: after a network failure, a new attempt finds the same entry again.
let salt;
const nFile = picker('n-file', () => { salt = null; $('n-go').disabled = !nFile.files[0]; $('n-out').replaceChildren(); inMargin(null); });

$('n-go').addEventListener('click', () => busy($('n-go'), $('n-out'), 'Inscription en cours, quelques secondes…', async () => {
  const file = nFile.files[0];
  salt ??= crypto.getRandomValues(new Uint8Array(32));
  const fileHash = await hashFile(file);
  const commitment = await commit(salt, fileHash);
  const { date, operation } = await persist(() => inscribe(commitment));

  const receipt = {
    version: 1, file: file.name, sha256: toHex(fileHash), salt: toHex(salt), commitment: toHex(commitment),
    date: date.toISOString(), network: config.network, contract: config.contract, operation,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' }));
  const download = link('Télécharger le reçu', url, `${file.name}.recu.json`);
  inMargin(date);
  show($('n-out'), 'ok', `Notarisé le ${when(date)}.`,
    'Rangez maintenant le reçu avec ce fichier exact. Sans l’un ou l’autre, la preuve est perdue.',
    download, 'Seule cette empreinte a été publiée :', fingerprint(receipt.commitment),
    operationLink(operation));
  download.click();
}));

const ready = () => { $('v-go').disabled = !(vFile.files[0] && vReceipt.files[0]); $('v-out').replaceChildren(); inMargin(null); };
const vFile = picker('v-file', ready);
const vReceipt = picker('v-receipt', ready);

const PROBLEMS = {
  'bad-receipt': 'Ce reçu est illisible ou incomplet.',
  'other-contract': 'Ce reçu renvoie à un autre registre que celui de ce site. Nous ne pouvons pas le confirmer.',
  'file-mismatch': 'Le fichier et le reçu ne correspondent pas : soit le fichier a été modifié depuis, soit ce n’est pas le bon reçu.',
  absent: 'Aucune inscription trouvée sur la blockchain pour ce reçu.',
};

$('v-go').addEventListener('click', () => busy($('v-go'), $('v-out'), 'Vérification…', async () => {
  const receipt = await vReceipt.files[0].text().then(JSON.parse).catch(() => null);
  const r = await verify(config, vFile.files[0], receipt);
  if (r.status !== 'ok') return show($('v-out'), 'bad', PROBLEMS[r.status]);
  inMargin(r.date);
  show($('v-out'), 'ok', `Preuve valide : ce fichier existait le ${when(r.date)}.`,
    'La date a été lue à l’instant dans le registre public, pas dans le reçu.',
    operationLink(receipt.operation));
}));
