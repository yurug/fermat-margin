#!/bin/sh
# Install or update the relay container. Usage: relay/deploy.sh <ssh-host> <key-file>
# The container joins Caddy's network and publishes no port.
set -eu
host=$1 key=$2
cd "$(dirname "$0")/.."
get() { node -e "import('./site/config.js').then((m) => console.log(m.default.$1))"; }
contract=$(get contract) bigmap=$(get bigMap) rpc=$(get rpc)
[ -n "$contract" ] || { echo "site/config.js has no contract" >&2; exit 1; }
npm run -s build:relay
ssh "$host" 'umask 077; mkdir -p ~/fermat-margin/data ~/fermat-margin/app'
scp -q relay/dist/server.cjs "$host:fermat-margin/app/server.cjs"
scp -q "$key" "$host:fermat-margin/app/relay.key"
ssh "$host" "chmod 600 ~/fermat-margin/app/relay.key
sudo docker rm -f fermat-relay >/dev/null 2>&1 || true
sudo docker run -d --name fermat-relay --restart unless-stopped --network matrix-for-agents_matrix \
  --user \$(id -u):\$(id -g) --read-only --cap-drop ALL --security-opt no-new-privileges --memory 256m \
  -v ~/fermat-margin/app:/app:ro -v ~/fermat-margin/data:/data \
  -e RPC=$rpc -e CONTRACT=$contract -e BIG_MAP=$bigmap -e ORIGIN=https://fermat-margin.eu,https://yurug.github.io \
  -e KEY_FILE=/app/relay.key -e STATE_FILE=/data/state.json -e COUNTS_FILE=/data/counts.json \
  node:20-alpine node /app/server.cjs
sleep 3; sudo docker logs fermat-relay"
