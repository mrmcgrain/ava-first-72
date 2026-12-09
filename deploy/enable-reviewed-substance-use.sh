#!/usr/bin/env bash
# Run as an Ava VPS administrator after the reviewed catalog release is live.
set -euo pipefail
[[ $EUID -eq 0 && $# -eq 1 && $1 =~ ^[a-f0-9]{40}$ ]] || exit 64
exec 9>/run/lock/ava-first-72-activate.lock
flock -w 30 9
release="$1"
[[ "$(readlink -f /srv/ava-first-72/current)" == "/srv/ava-first-72/releases/$release" ]]
python3 - "/srv/ava-first-72/current/catalog/211-substance-use-reviewed.json" <<'PY'
import json, sys
with open(sys.argv[1]) as source:
    assert set(json.load(source)) == {'R0626','R0630','R0631','R0632','R0633','R0634','R0635','R0636','R0638'}
PY
db() {
  docker exec -i ava-first-72-catalog psql -X -v ON_ERROR_STOP=1 -At -U ava_catalog_admin -d ava_first_72_catalog "$@"
}
was_enabled="$(db -c "SELECT enabled FROM luna211.gates WHERE key='substance-use'")"
[[ $was_enabled == 't' || $was_enabled == 'f' ]]
if [[ $was_enabled == 'f' ]]; then
  db <<'SQL'
BEGIN;
SELECT pg_advisory_xact_lock(hashtext('ava-first-72-catalog-import'));
DO $guard$
BEGIN
  IF (SELECT count(*) FROM luna211.resource_gates WHERE gate_key='substance-use') <> 18
     OR (SELECT count(*) FROM luna211.resource_gates
         WHERE gate_key='substance-use' AND resource_id IN
           ('R0626','R0630','R0631','R0632','R0633','R0634','R0635','R0636','R0638')) <> 9 THEN
    RAISE EXCEPTION 'Expected the reviewed substance-use export';
  END IF;
  UPDATE luna211.gates SET enabled=true WHERE key='substance-use' AND enabled=false;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Substance-use gate changed concurrently';
  END IF;
END
$guard$;
COMMIT;
SQL
fi
verify() {
  curl --fail --silent --max-time 10 'http://127.0.0.1:3072/api/knowledge' | python3 -c '
import json, sys
gate = next(g for g in json.load(sys.stdin)["gates"] if g["key"] == "substance-use")
assert gate["enabled"] is True and gate["available"] == 9 and gate["stored"] == 18, gate
print("Verified 9 reviewed substance-use listings enabled in the private demo.")
'
}
if ! verify; then
  if [[ $was_enabled == 'f' ]]; then
    db -c "UPDATE luna211.gates SET enabled=false WHERE key='substance-use';"
  fi
  exit 1
fi
