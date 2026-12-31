# Notarize a file yourself

*[En français](NOTARISER.md)*

You do not have to trust the site, or its relay. The contract accepts an entry from anyone, and the receipt is a file
that you can write yourself. There are two ways:

| | You avoid | You need |
|---|---|---|
| [Without the site](#3a-send-it-to-the-relay-free) | the web page | `curl`, `jq`, `openssl`, `xxd` |
| [Without the site or the relay](#3b-or-pay-for-the-entry-yourself) | the page and the relay | the same, `octez-client`, and some tez on Etherlink |

In both cases, you still trust Etherlink for the date. The commands are for Linux. On macOS, replace `sha256sum` with
`shasum -a 256`.

## 1. Choose the file and the register

```sh
file=thesis.pdf
contract=KT1Q1VUWPzfjY5H6qw43VyUXGttdBtabfHHW
bigmap=86
rpc=https://michelson.etherlink.mainnet.octez.io
```

The program of the contract is in [`contract/notary.mich`](contract/notary.mich). To compare it with the one on chain:
`curl -s $rpc/chains/main/blocks/head/context/contracts/$contract/script | jq .code`

## 2. Compute the fingerprint

```sh
salt=$(openssl rand -hex 32)
sha256=$(sha256sum < "$file" | cut -c1-64)
commitment=$(printf %s "$salt$sha256" | xxd -r -p | sha256sum | cut -c1-64)
echo "salt $salt, commitment $commitment"
```

The salt is a random number. It prevents someone who guesses the content of your file from finding its entry. Keep it: without
it, the proof is lost.

## 3a. Send it to the relay (free)

```sh
operation=$(curl -s https://relais.fermat-margin.eu/ -d "{\"commitment\":\"$commitment\"}" | jq -r .operation)
echo "$operation"
```

The relay receives only the fingerprint. It cannot cheat you: in step 4, you read the entry in the register yourself.

## 3b. Or pay for the entry yourself

You need [`octez-client`](https://octez.tezos.com/docs/introduction/howtoget.html) and an account, here `me`, with tez on
Etherlink. One entry costs about 0.001 tez; `octez-client` asks for a higher
limit, because it estimates with the prices of Tezos.

```sh
octez-client --endpoint $rpc transfer 0 from me to $contract --entrypoint notarize --arg "0x$commitment" --burn-cap 0.02
operation=
```

`octez-client` prints the hash of the operation. You can put it in `operation`, but the proof does not need it.

<details>
<summary>Move tez from Tezos to Etherlink</summary>

The [official bridge](https://docs.etherlink.com/evm/bridging/bridging-tezos/) credits the same `tz1` address on Etherlink. This
example moves 1 tez, enough for about 1000 entries. Check the two addresses in the documentation of the bridge before you send.
Moving tez back takes 15 days.

```sh
address=tz1...   # your address
hash=$(python3 -c 'import sys
n = 0
for c in sys.argv[1]: n = n * 58 + "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz".index(c)
print(n.to_bytes(27, "big")[3:23].hex())' "$address")
octez-client --endpoint https://rpc.tzkt.io/mainnet transfer 1 from me to KT1Wj8SUGmnEPFqyahHAcjcNQwe6YGhEXJb5 \
  --entrypoint deposit --arg "Pair \"sr1Ghq66tYK9y3r8CC1Tf8i8m5nxh8nTvZEf\" 0x01dad801960000${hash}c0" --burn-cap 0.2
```

These are the parameters that the relay uses ([`relay/topup.js`](relay/topup.js)). They work only for a `tz1` address.

</details>

## 4. Read the date in the register, and write the receipt

```sh
key=$(octez-client --endpoint $rpc hash data "0x$commitment" of type bytes | sed -n 's/^Script-expression-ID-Hash: //p')
time=$(curl -s $rpc/chains/main/blocks/head/context/big_maps/$bigmap/$key | jq -r .int)
date=$(jq -nr "$time | todate")
jq -n --arg file "$file" --arg sha256 "$sha256" --arg salt "$salt" --arg commitment "$commitment" --arg date "$date" \
  --arg contract "$contract" --arg operation "$operation" \
  '{version: 1, $file, $sha256, $salt, $commitment, $date, network: "NetXohUVN5QWR4f", $contract, $operation}' > "$file.recu.json"
cat "$file.recu.json"
```

If you do not have `octez-client`, find the entry on
[TzKT](https://etherlink.tzkt.io/KT1Q1VUWPzfjY5H6qw43VyUXGttdBtabfHHW), an independent explorer, and set `date` by hand.

Keep the receipt with this exact file. You can check it [by hand](VERIFY.md), or on [the site](https://fermat-margin.eu/).
