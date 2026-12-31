#!/bin/sh
# Print the daily totals. Usage: relay/stats.sh [ssh-host]
set -eu
ssh "${1:-daneel}" 'cat ~/fermat-margin/data/counts.json 2>/dev/null || echo {}' | node -e '
const days = JSON.parse(require("fs").readFileSync(0, "utf8"));
const sum = (d, p) => Object.entries(d).filter(([k]) => k.startsWith(p)).reduce((n, [, v]) => n + v, 0);
const langs = {};
console.table(Object.fromEntries(Object.entries(days).map(([day, d]) => {
  for (const [k, v] of Object.entries(d)) if (k.startsWith("home:")) langs[k.slice(5)] = (langs[k.slice(5)] ?? 0) + v;
  return [day, { home: sum(d, "home:"), donation: sum(d, "give:"), notarized: d.notarized ?? 0, verified: d.verified ?? 0 }];
})));
console.log("Home page by language:", langs);'
