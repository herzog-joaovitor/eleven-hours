#!/usr/bin/env bash
# Runs the real setup.sh in a temporary folder, with a stand-in for Docker.
set -euo pipefail
unset DB_PASSWORD TUNNEL_TOKEN
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
mkdir "$root/bin" "$root/deploy"
cp "$(dirname "$0")/setup.sh" "$root/deploy/"
cat > "$root/bin/docker" << 'STUB'
#!/usr/bin/env bash
echo "$*" >> "$ROOT/docker.log"
[ ! -e "$ROOT/no-docker" ]
STUB
chmod +x "$root/bin/docker"

env=$root/deploy/.env
setup() { ROOT=$root PATH=$root/bin:$PATH "$@" "$root/deploy/setup.sh" 2>&1; }
check() { # what should be true, then a command
  local what=$1
  shift
  if "$@"; then echo "ok    $what"; else
    echo "FAIL  $what"
    exit 1
  fi
}

touch "$root/no-docker"
check "stops when Docker is missing" eval '! setup env TUNNEL_TOKEN=x > /dev/null'
check "and changes nothing" test ! -e "$env"
rm "$root/no-docker"

out=$(setup env TUNNEL_TOKEN='cloudflared service install secret')
check "takes the token from the whole install command" grep -qx 'TUNNEL_TOKEN=secret' "$env"
check "never shows the token" eval '! grep -q secret <<< "$out"'
check "makes up a database password" grep -qxE 'DB_PASSWORD=[0-9a-f]{48}' "$env"
check "keeps the settings private" test "$(stat -c %a "$env")" = 600
check "starts everything and waits until it is well" grep -qx 'compose up -d --build --wait' "$root/docker.log"

before=$(cat "$env")
setup env > /dev/null
check "keeps its settings when it runs again" test "$(cat "$env")" = "$before"
setup env TUNNEL_TOKEN=new > /dev/null
check "replaces the token when it gets a new one" grep -qx 'TUNNEL_TOKEN=new' "$env"
check "and keeps the password" grep -qxF "$(grep DB_ <<< "$before")" "$env"
