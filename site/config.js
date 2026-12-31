// The contract that verification trusts. Never read these values from a receipt.
export default {
  network: 'NetXohUVN5QWR4f', // Etherlink mainnet, Michelson interface
  rpc: 'https://michelson.etherlink.mainnet.octez.io',
  explorer: 'https://etherlink.tzkt.io',
  contract: 'KT1Q1VUWPzfjY5H6qw43VyUXGttdBtabfHHW',
  bigMap: '86',
  relay: 'https://fermat-margin.137-74-40-211.sslip.io/',
  payer: 'tz1bEciq2GRNjUXqwuF3XkzhHF3rRV4RVxZH', // pays every entry
  entryCost: 950, // mutez per entry, fee and storage: 941 measured on 2026-12-31
  quotes: 'https://api.tzkt.io/v1/quotes/last', // current price of tez
  eurPerTez: 0.188, // used when the current price cannot be read: 2026-12-31
};
