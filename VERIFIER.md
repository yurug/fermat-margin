# Vérifier une preuve sans le site

*[In English](VERIFY.md)*

Il faut le fichier, son reçu, et un nœud Etherlink qui expose l’interface Michelson.

1. Calculer l’empreinte inscrite. Elle doit être égale au champ `commitment` du reçu :

   ```sh
   salt=$(jq -r .salt recu.json)
   { printf %s "$salt" | xxd -r -p
     sha256sum < fichier | cut -c1-64 | xxd -r -p
     if jq -e 'has("note")' recu.json > /dev/null; then jq -j .note recu.json | sha256sum | cut -c1-64 | xxd -r -p; fi
   } | sha256sum
   ```

2. La chercher dans le contrat. Il doit être celui de [`site/config.js`](site/config.js), et non
   seulement celui qu’indique le reçu. `<bigMap>` figure dans le même fichier :

   ```sh
   octez-client --endpoint https://michelson.etherlink.mainnet.octez.io hash data "0x<commitment>" of type bytes
   curl https://michelson.etherlink.mainnet.octez.io/chains/main/blocks/head/context/big_maps/<bigMap>/<script-expression-id-hash>
   ```

   La réponse est la date d’inscription. `404` signifie que l’inscription n’existe pas.
