import config from './config.js';
import { showCredits } from './credits.js';

showCredits(document.getElementById('credits'));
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
