#!/usr/bin/env bash
# Sets up and starts everything. Safe to run again: it keeps the settings it already has.
# To run it without questions, or to replace the token, set TUNNEL_TOKEN.
set -euo pipefail
cd "$(dirname "$0")"
docker compose version > /dev/null 2>&1 || {
  echo "Install Docker with Compose first: https://docs.docker.com/engine/install/" >&2
  exit 1
}
umask 077 # .env holds secrets
touch .env

has() { grep -q "^$1=." .env; }
save() { # name, value
  local rest
  rest=$(grep -v "^$1=" .env || true)
  printf '%s\n%s=%s\n' "$rest" "$1" "$2" | sed '/^$/d' > .env.new
  mv .env.new .env
}

has DB_PASSWORD || save DB_PASSWORD "$(openssl rand -hex 24)"
token=${TUNNEL_TOKEN:-}
while [ -z "$token" ] && ! has TUNNEL_TOKEN; do
  read -rsp "Tunnel token (it won't show as you paste): " token < /dev/tty
  echo
done
# The whole install command also works: the token is its last word.
[ -z "$token" ] || save TUNNEL_TOKEN "${token##* }"
unset TUNNEL_TOKEN DB_PASSWORD # Compose would prefer these to the saved ones

docker compose up -d --build --wait
docker compose ps
