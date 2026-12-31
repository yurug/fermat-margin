# Fermat Margin

Prove that a piece of research existed on a given date, without revealing it.

**Site: https://fermat-margin.eu/** (in eleven languages)

The browser computes a salted fingerprint of the file. A relay, funded by donations, records it in a
Michelson contract on Tezos X (Etherlink mainnet). The researcher keeps the file and a receipt, and needs
neither an account nor a wallet. The file never leaves their computer.

The proof shows that the file existed no later than that date. It does not show who wrote it, or that no AI
was used. To tie the file to a key, sign it before notarizing it: run `gpg --sign thesis.pdf`, then notarize
`thesis.pdf.gpg`.

## Do it without the site

- [Notarize a file yourself](NOTARIZE.md), without the site or the relay ([en français](NOTARISER.md))
- [Verify a proof](VERIFY.md) ([en français](VERIFIER.md))

## Funding

Each entry costs about 0.001 tez, paid by `tz1bEciq2GRNjUXqwuF3XkzhHF3rRV4RVxZH`.
[Make a donation](https://fermat-margin.eu/en/financer.html). Donations arrive on Tezos (layer 1). Every hour,
the relay moves them to the same address on Etherlink, once they reach 1.2 tez (`relay/topup.js`).

## Usage counts

The page reports three things to the relay: a page was opened, in which language, and a proof was verified. The relay
keeps daily totals only (`relay/counts.js`): no cookie, no identifier, no IP address. `relay/stats.sh` prints them.

## Layout

| Folder | Role |
|---|---|
| `contract/` | The contract: one entrypoint, `notarize`. No administrator, no change, no deletion |
| `site/` | The static page, served as is |
| `i18n/` | The translations |
| `relay/` | The server that signs and pays. It receives only the fingerprint |
| `kb/` | Specification, properties and risks |

## Translate

French is the source: `site/index.html`, `site/financer.html` and `site/messages/fr.js`. Each other language has a
dictionary, `i18n/<lang>.json`, and its messages, `site/messages/<lang>.js`. `npm run translate` writes
`site/<lang>/` and fails if a translation is missing. Do not edit `site/<lang>/` by hand.

No native speaker has reviewed the translations yet. Corrections are welcome:
[open an issue](https://github.com/yurug/fermat-margin/issues) or write to support@fermat-margin.eu.

## Develop

```sh
npm ci
npm test                 # OCTEZ_CLIENT=<path> enables the contract tests
npm run build:relay      # writes relay/dist/server.cjs
```

`test/e2e.mjs` runs through the page in Chrome against a local Etherlink sandbox.

## License

[MIT](LICENSE)
