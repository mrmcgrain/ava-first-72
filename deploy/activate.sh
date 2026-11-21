#!/usr/bin/env bash
# Root-owned, narrowly authorized service switch. Never executes project scripts as root.
set -euo pipefail
[[ $# -eq 1 && $1 =~ ^[a-f0-9]{40}$ ]] || exit 64
exec 8>/run/lock/ava-first-72-activate.lock
flock -w 120 8
release_sha=$1
base=/srv/ava-first-72
target="$base/releases/$release_sha"
[[ -d "$target" && ! -L "$target" && -f "$target/src/server.mjs" ]] || exit 65
[[ $(realpath "$target") == "$target" ]] || exit 65
previous=$(readlink "$base/current" || true)
if [[ -n "$previous" && ! $previous =~ ^/srv/ava-first-72/releases/[a-f0-9]{40}$ ]]; then exit 65; fi

wait_for_health() {
  local expected_sha=$1
  for attempt in {1..30}; do
    if curl --fail --silent --max-time 2 http://127.0.0.1:3072/api/health | python3 -c 'import json,sys; x=json.load(sys.stdin); assert x["status"]=="ok" and x["project"]=="ava-first-72" and isinstance(x["fictional"],bool) and x["voice_configured"] is True and x["release"]==sys.argv[1]' "$expected_sha" 2>/dev/null; then
      return 0
    fi
    sleep 1
  done
  return 1
}

set_current() {
  ln -sfn "$1" "$base/.current-next"
  mv -Tf "$base/.current-next" "$base/current"
  printf 'AVA_RELEASE_SHA=%s\n' "${1##*/}" > /etc/ava-first-72/release.env
  chmod 600 /etc/ava-first-72/release.env
}
rollback() {
  trap - ERR
  if [[ -n "$previous" ]]; then
    set_current "$previous"
    systemctl reset-failed ava-first-72.service
    if systemctl restart ava-first-72.service && wait_for_health "${previous##*/}"; then
      echo 'Deployment failed. Restored and verified the previous release.' >&2
    else
      echo 'Deployment failed. Previous release selected but health requires administrator attention.' >&2
    fi
  else
    systemctl stop ava-first-72.service || true
    rm -f "$base/current"
    echo 'Initial deployment failed. No previous release exists.' >&2
  fi
  exit 1
}
trap rollback ERR
set_current "$target"
systemctl reset-failed ava-first-72.service
systemctl restart ava-first-72.service
wait_for_health "$release_sha"
trap - ERR
echo "Healthy Ava First 72 release $release_sha"
