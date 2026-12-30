import config from './config.js';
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
  if (download) a.download = download;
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

async function busy(button, out, message, action) {
  button.disabled = true;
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

// Live demonstration of a fingerprint
const demo = async () => { $('d-hash').textContent = toHex(await hashFile(new Blob([$('d-text').value]))); };
$('d-text').addEventListener('input', demo);
demo();

const nFile = picker('n-file', () => { $('n-go').disabled = !nFile.files[0]; $('n-out').replaceChildren(); });

$('n-go').addEventListener('click', () => busy($('n-go'), $('n-out'), 'Inscription en cours, quelques secondes…', async () => {
  const file = nFile.files[0];
  const salt = crypto.getRandomValues(new Uint8Array(32));
  const fileHash = await hashFile(file);
  const commitment = await commit(salt, fileHash);

  const res = await fetch(config.relay, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ commitment: toHex(commitment) }),
  });
  if (res.status === 429) throw failure('Limite d’utilisation atteinte. Réessayez plus tard.');
  const answer = await res.json();

  // Do not trust the relay: read the date on chain.
  const date = await lookup(config, commitment);
  if (!date) throw failure('L’inscription n’a pas abouti. Réessayez.');

  const receipt = {
    version: 1, file: file.name, sha256: toHex(fileHash), salt: toHex(salt), commitment: toHex(commitment),
    date: date.toISOString(), network: config.network, contract: config.contract, operation: answer.operation ?? null,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' }));
  const download = link('Télécharger le reçu', url, `${file.name}.recu.json`);
  show($('n-out'), 'ok', `Notarisé le ${when(date)}.`,
    `Seule cette empreinte a été publiée : ${receipt.commitment}`,
    'À faire maintenant : rangez le reçu à côté de ce fichier exact. Sans l’un ou l’autre, la preuve est perdue.',
    download);
  download.click();
}));

const ready = () => { $('v-go').disabled = !(vFile.files[0] && vReceipt.files[0]); $('v-out').replaceChildren(); };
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
  show($('v-out'), 'ok', `Preuve valide : ce fichier existait le ${when(r.date)}.`,
    'La date a été lue à l’instant dans le registre public, pas dans le reçu.',
    link('Voir le registre sur la blockchain', `${config.explorer}/${config.contract}`));
}));
