# État

Fait : contrat, page, relais, tests, dépôt public, site Caddy sur daneel.

Prochaine étape, une fois le relais `tz1bEciq2GRNjUXqwuF3XkzhHF3rRV4RVxZH` financé sur l'interface Michelson d'Etherlink mainnet :

1. `RPC=https://michelson.etherlink.mainnet.octez.io KEY_FILE=~/.secrets.d/fermat-margin/relay.key node scripts/deploy.mjs`
2. Reporter `contract` et `bigMap` dans `site/config.js`.
3. `relay/deploy.sh daneel ~/.secrets.d/fermat-margin/relay.key`
4. Commit, push, puis essai réel sur le site.
