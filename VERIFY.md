# Verify a proof without the site

*[En français](VERIFIER.md)*

You need the file, its receipt (`.recu.json`), and an Etherlink node that serves the Michelson interface.

1. Compute the recorded fingerprint. It must equal the `commitment` field of the receipt:

   ```sh
   salt=$(jq -r .salt receipt.json)
   { printf %s "$salt" | xxd -r -p
     sha256sum < file | cut -c1-64 | xxd -r -p
     if jq -e 'has("note")' receipt.json > /dev/null; then jq -j .note receipt.json | sha256sum | cut -c1-64 | xxd -r -p; fi
   } | sha256sum
   ```

2. Look it up in the contract. It must be the contract in [`site/config.js`](site/config.js), not merely the one named in
   the receipt. `<bigMap>` is in the same file:

   ```sh
   octez-client --endpoint https://michelson.etherlink.mainnet.octez.io hash data "0x<commitment>" of type bytes
   curl https://michelson.etherlink.mainnet.octez.io/chains/main/blocks/head/context/big_maps/<bigMap>/<script-expression-id-hash>
   ```

   The answer is the date of the entry. `404` means that there is no such entry.
