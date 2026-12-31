# État

En service depuis le 31 décembre 2026 : contrat `KT1Q1VUWPzfjY5H6qw43VyUXGttdBtabfHHW` (big_map 86), relais sur daneel,
dons transférés du layer 1 chaque heure.

Prochaine étape, si `fermat-margin.eu` est acheté :

1. DNS : `A`/`AAAA` de la racine vers GitHub Pages, `CNAME` de `www` vers `yurug.github.io`, `A` de `relais` vers 137.74.40.211.
2. Pages : domaine personnalisé `fermat-margin.eu`, puis HTTPS imposé.
3. `ORIGIN` dans `relay/deploy.sh`, `relay` dans `site/config.js`, `connect-src` dans `site/index.html`, bloc Caddy de `relais.fermat-margin.eu`.
4. Redéployer le relais, puis un essai réel.
