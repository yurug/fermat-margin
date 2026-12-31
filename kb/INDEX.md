# Fermat Margin: knowledge base

Notarize a research file on Tezos X without revealing it. Sized as a light socrask project:
this page is the whole specification. Risks are in [risks.md](risks.md).

## Architecture

- `site/`: static page (GitHub Pages). Hashes, talks to the relay, reads the chain.
- `relay/`: small Node server in a container. Signs and pays. Holds the only key.
- `contract/notary.mich`: Michelson contract on Etherlink mainnet, Michelson interface.

## Formats

- `commitment = SHA-256(salt || SHA-256(file))`, `salt` = 32 random bytes. With a note (receipt version 2):
  `SHA-256(salt || SHA-256(file) || SHA-256(UTF-8 note))`. The lengths differ, so one form never passes for the other.
- Contract storage: `big_map bytes timestamp`, commitment to block time.
- Receipt (JSON): `version, file, note (optional), sha256, salt, commitment, date, network, contract, operation`.
- Relay: `POST /` with `{"commitment": "<64 hex>"}` returns `{"operation": "o..." | null}`.

## Properties

| ID | Property | Check |
|---|---|---|
| P1 | An entry is never changed or removed. A second call with the same commitment fails | `test/contract.test.mjs` |
| P2 | The contract accepts only 32-byte commitments, from anyone. It has no admin | `test/contract.test.mjs` |
| P3 | The file, its name and its plain hash never leave the browser. Only the commitment does, and the anonymous events of P11 | `test/core.test.mjs`, end-to-end test |
| P4 | Verification uses the date on chain and the contract in `site/config.js`, never those in the receipt | `test/core.test.mjs` |
| P5 | A changed file never verifies, nor a receipt whose salt, commitment or note was changed, added or removed | `test/core.test.mjs` |
| P6 | Verification needs neither the relay nor an indexer, only a Michelson RPC | end-to-end test |
| P7 | The relay sends one operation at a time and stops at its daily limit | `test/relay.test.mjs` |
| P8 | A flood of refused requests does not delay other users. At most 20 requests wait | `test/relay.test.mjs` |
| P9 | Gifts received on layer 1 only ever go to the relay's own address on Etherlink, by the published bridge | `test/topup.test.mjs` |
| P10 | A network failure after the entry does not lose the receipt: a new attempt reuses the same commitment | end-to-end test |
| P11 | Visits are kept only as daily totals: page and language, proofs verified, entries paid. No IP, cookie or identifier is stored | `test/counts.test.mjs`, end-to-end test |

## Limits (stated to the user)

- It proves that a file existed at a date. It does not prove authorship or absence of AI. The page suggests signing the file with GPG first: this ties the file to a key, not the work to its author.
- A lost receipt is a lost proof: nobody can recover the salt.
- A note is dated with the file, but nothing shows that what it says is true. The relay never receives it.
- The date comes from the Etherlink sequencer clock.
- Every entry is signed by the relay: the chain does not say who notarized.
- One person can notarize many versions, even contradictory ones, and show only one.
- Many IP addresses together can use up the daily limit: the service then stops until the next day.
- Whoever controls the page, its GitHub account or the RPC can show a false result. The manual check in `VERIFY.md` avoids the page.

- The service stops when its account is empty. The page shows the balance and `entryCost` in `site/config.js` turns it into entries.
- Gifts under 1.2 tez wait on layer 1 for the next ones. Leaving Etherlink takes 15 days, so moved gifts stay there.

## Languages

French is the source; ten translations are generated from it by `scripts/translate.mjs`. Choice of languages: OpenAlex,
840,843 works in mathematics from 2020 to 2025, each country counted in its main language of research. The eleven
languages cover 81 % (English 31, Chinese 13, French 7, German 6, Arabic 5, Spanish 4, Russian 4, Italian 3,
Portuguese 3, Japanese 3, Turkish 2). The translations were written by Claude and not reviewed by native speakers.

## Legal claims on the page (checked 2026-12-31)

- eIDAS art. 41(1) and art. 45 duodecies(1) (regulation 2024/1183): read in the Council's French texts.
- TJ Marseille, 20 March 2025, AZ Factory v Valeria Moda: judgment read on legalis.net. First instance, defended; appeal status unknown.

## Out of scope for v1

Merkle batching, co-signature, AI-use declaration, Git/PLMlab/Jupyter integration.
