# Fermat Margin

Prouver qu’un travail de recherche existait à une date donnée, sans le dévoiler.

**Site : https://fermat-margin.eu/**

Le navigateur calcule une empreinte salée du fichier. Un relais l’inscrit, grâce à des dons, dans un
contrat Michelson sur Tezos X (Etherlink mainnet). Le chercheur garde le fichier et un reçu.
Il n’a besoin ni de compte, ni de wallet.

La preuve établit que le fichier existait au plus tard à cette date. Elle n’établit ni sa
paternité, ni l’absence de recours à l’IA. Pour lier le fichier à une clé, le signer avant
de le notariser : `gpg --sign these.pdf`, puis notariser `these.pdf.gpg`.

*[How to verify a proof without the site, in English](VERIFY.md)*

## Vérifier sans ce site

Il faut le fichier, son reçu, et un nœud Etherlink qui expose l’interface Michelson.

1. Calculer l’empreinte inscrite. Elle doit être égale au champ `commitment` du reçu :

   ```sh
   salt=$(jq -r .salt recu.json)
   { printf %s "$salt" | xxd -r -p; sha256sum < fichier | cut -c1-64 | xxd -r -p; } | sha256sum
   ```

2. La chercher dans le contrat. Il doit être celui de [`site/config.js`](site/config.js), et non
   seulement celui qu’indique le reçu :

   ```sh
   octez-client --endpoint https://michelson.etherlink.mainnet.octez.io hash data "0x<commitment>" of type bytes
   curl https://michelson.etherlink.mainnet.octez.io/chains/main/blocks/head/context/big_maps/<bigMap>/<script-expression-id-hash>
   ```

   La réponse est la date d’inscription.

## Financement

Chaque inscription coûte environ 0,001 tez, payés par `tz1bEciq2GRNjUXqwuF3XkzhHF3rRV4RVxZH`.
[Faire un don](https://fermat-margin.eu/financer.html). Les dons arrivent sur Tezos (layer 1) ;
le relais les transfère chaque heure à la même adresse sur Etherlink (`relay/topup.js`).

## Organisation

| Dossier | Rôle |
|---|---|
| `contract/` | Le contrat : un point d’entrée, `notarize`. Ni administrateur, ni modification, ni effacement |
| `site/` | La page statique, sans étape de build |
| `relay/` | Le serveur qui signe et paie. Il ne reçoit que l’empreinte |
| `kb/` | Spécification, propriétés et risques |

## Traduire

Le français fait foi : `site/index.html`, `site/financer.html` et `site/messages/fr.js`. Chaque langue a son dictionnaire
`i18n/<langue>.json` et ses messages `site/messages/<langue>.js`. `npm run translate` écrit `site/<langue>/` et échoue
s’il manque une traduction. Ne pas modifier `site/<langue>/` à la main. Ces traductions n’ont pas été relues par des locuteurs natifs :
les corrections sont bienvenues.

## Développer

```sh
npm ci
npm test                                   # OCTEZ_CLIENT=<chemin> active les tests du contrat
npm run build:relay                        # relay/dist/server.cjs
```

`test/e2e.mjs` parcourt la page dans Chrome contre une sandbox Etherlink locale.

## Licence

[MIT](LICENSE)
