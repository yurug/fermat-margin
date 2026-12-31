# Notariser un fichier soi-même

*[In English](NOTARIZE.md)*

Vous n’avez pas à faire confiance au site, ni à son relais, le serveur qui paie les inscriptions. Le contrat accepte une
inscription de n’importe qui, et le reçu est un fichier que vous pouvez écrire vous-même. Il y a deux façons de faire :

| | Vous vous passez | Il vous faut |
|---|---|---|
| [Sans le site](#3a-lenvoyer-au-relais-gratuit) | de la page web | `curl`, `jq`, `openssl`, `xxd` |
| [Sans le site ni le relais](#3b-ou-payer-linscription-vous-même) | de la page et du relais | les mêmes, `octez-client`, et quelques tez sur Etherlink |

Dans les deux cas, vous faites encore confiance à Etherlink pour la date. Les commandes sont pour Linux. Sur macOS, remplacez
`sha256sum` par `shasum -a 256`.

## 1. Choisir le fichier et le registre

```sh
file=these.pdf
contract=KT1Q1VUWPzfjY5H6qw43VyUXGttdBtabfHHW
bigmap=86
rpc=https://michelson.etherlink.mainnet.octez.io
```

Le programme du contrat est dans [`contract/notary.mich`](contract/notary.mich). Pour le comparer à celui de la blockchain :
`curl -s $rpc/chains/main/blocks/head/context/contracts/$contract/script | jq .code`

## 2. Calculer l’empreinte

```sh
salt=$(openssl rand -hex 32)
sha256=$(sha256sum < "$file" | cut -c1-64)
commitment=$(printf %s "$salt$sha256" | xxd -r -p | sha256sum | cut -c1-64)
echo "salt $salt, commitment $commitment"
```

`salt` est un nombre aléatoire. Il empêche quelqu’un qui devine le contenu de votre fichier de retrouver son inscription.
Gardez-le : sans lui, la preuve est perdue.

## 3a. L’envoyer au relais (gratuit)

```sh
operation=$(curl -s https://relais.fermat-margin.eu/ -d "{\"commitment\":\"$commitment\"}" | jq -r .operation)
echo "$operation"
```

Le relais ne reçoit que l’empreinte. Il ne peut pas vous tromper : à l’étape 4, vous lisez vous-même l’inscription dans le registre.

## 3b. Ou payer l’inscription vous-même

Il vous faut [`octez-client`](https://octez.tezos.com/docs/introduction/howtoget.html) et un compte, nommé ici `me`, qui
possède des tez sur Etherlink. Une inscription coûte environ 0,001 tez ; `octez-client` demande un plafond plus élevé, car il
estime avec les prix de Tezos.

```sh
octez-client --endpoint $rpc transfer 0 from me to $contract --entrypoint notarize --arg "0x$commitment" --burn-cap 0.02
operation=
```

`octez-client` affiche l’identifiant de l’opération. Vous pouvez le mettre dans `operation`, mais la preuve n’en a pas besoin.

<details>
<summary>Transférer des tez de Tezos vers Etherlink</summary>

Le [pont officiel](https://docs.etherlink.com/evm/bridging/bridging-tezos/) crédite la même adresse `tz1` sur Etherlink. Cet
exemple transfère 1 tez, de quoi payer environ 1000 inscriptions. Avant d’envoyer, comparez les deux adresses à celles de la
documentation du pont. Le retour prend 15 jours.

```sh
address=tz1...   # votre adresse
hash=$(python3 -c 'import sys
n = 0
for c in sys.argv[1]: n = n * 58 + "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz".index(c)
print(n.to_bytes(27, "big")[3:23].hex())' "$address")
octez-client --endpoint https://rpc.tzkt.io/mainnet transfer 1 from me to KT1Wj8SUGmnEPFqyahHAcjcNQwe6YGhEXJb5 \
  --entrypoint deposit --arg "Pair \"sr1Ghq66tYK9y3r8CC1Tf8i8m5nxh8nTvZEf\" 0x01dad801960000${hash}c0" --burn-cap 0.2
```

Ce sont les paramètres qu’utilise le relais ([`relay/topup.js`](relay/topup.js)). Ils ne valent que pour une adresse `tz1`.

</details>

## 4. Lire la date dans le registre et écrire le reçu

```sh
key=$(octez-client --endpoint $rpc hash data "0x$commitment" of type bytes | sed -n 's/^Script-expression-ID-Hash: //p')
time=$(curl -s $rpc/chains/main/blocks/head/context/big_maps/$bigmap/$key | jq -r .int)
date=$(jq -nr "$time | todate")
jq -n --arg file "$file" --arg sha256 "$sha256" --arg salt "$salt" --arg commitment "$commitment" --arg date "$date" \
  --arg contract "$contract" --arg operation "$operation" \
  '{version: 1, $file, $sha256, $salt, $commitment, $date, network: "NetXohUVN5QWR4f", $contract, $operation}' > "$file.recu.json"
cat "$file.recu.json"
```

Sans `octez-client`, cherchez l’inscription sur
[TzKT](https://etherlink.tzkt.io/KT1Q1VUWPzfjY5H6qw43VyUXGttdBtabfHHW), un explorateur indépendant, et donnez vous-même sa valeur à `date`.

Gardez le reçu avec ce fichier exact. Vous pouvez le vérifier [à la main](VERIFIER.md) ou sur [le site](https://fermat-margin.eu/).
