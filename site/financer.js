import config from './config.js';
import { showCredits } from './credits.js';
import { euros, showEuros } from './euros.js';

showCredits(document.getElementById('credits'));
showEuros().then((r) => {
  if (r.live) document.getElementById('rate').textContent = `Aujourd’hui, 1 tez vaut ${euros(1, r.eur)}.`;
});
document.getElementById('per-tez').textContent = (Math.round(1e4 / config.entryCost) * 100).toLocaleString('fr-FR');

const button = document.getElementById('copy');
button.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(document.getElementById('payer').textContent);
    button.textContent = 'Adresse copiée';
  } catch {
    getSelection().selectAllChildren(document.getElementById('payer'));
    button.textContent = 'Adresse sélectionnée : copiez-la';
  }
});
