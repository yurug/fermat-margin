# Risks

| Risk | Level | Status |
|---|---|---|
| Browser cannot read the big_map without an indexer | high | Retired: mainnet RPC returns 200 for a present key, 404 for an absent one, with CORS open |
| Mainnet Michelson interface not available | high | Retired: chain `NetXohUVN5QWR4f` answers, contracts are live |
| `simulate_operation` is partial, so fee estimation may fail | medium | Retired: it does fail on the sandbox. Fee, gas and storage limits are explicit |
| Relay key is drained by abuse | medium | Accepted: small balance, per-IP and daily limits |
| The relay host name depends on sslip.io | low | Accepted for v1. Replace it with an own DNS name in `site/config.js`, the page CSP and Caddy |
| Gifts land on Tezos layer 1, where the relay cannot spend them | high | Retired: the relay moves them every hour. Tried on mainnet with 1 tez, then 28.8 |
| A network failure right after the entry loses the salt, so the receipt | high | Retired: seen once on mainnet (cause not identified). The page retries with the same salt |
| Purchase routes on the help page change (fees, suspended providers) | medium | Accepted: dated on the page. No purchase was tested |
