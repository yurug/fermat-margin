import config from './config.js';
import { lang, t } from './i18n.js';
import { count } from './count.js';
import { showCredits } from './credits.js';
import { euros, showEuros } from './euros.js';

count(`give:${document.documentElement.lang}`);
showCredits(document.getElementById('credits'));
showEuros().then((r) => {
  if (r.live) document.getElementById('rate').textContent = t.rate(euros(1, r.eur));
});
document.getElementById('per-tez').textContent = (Math.round(1e4 / config.entryCost) * 100).toLocaleString(lang);

const button = document.getElementById('copy');
button.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(document.getElementById('payer').textContent);
    button.textContent = t.copied;
  } catch {
    getSelection().selectAllChildren(document.getElementById('payer'));
    button.textContent = t.selected;
  }
});
