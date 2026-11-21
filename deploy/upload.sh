#!/usr/bin/env bash
# Forced SSH command. This user can upload and activate only Ava releases.
set -euo pipefail
umask 027
if [[ ! ${SSH_ORIGINAL_COMMAND:-} =~ ^deploy\ ([a-f0-9]{40})$ ]]; then
  echo 'Expected deploy followed by one full Git commit SHA.' >&2
  exit 64
fi
release_sha=${BASH_REMATCH[1]}
base=/srv/ava-first-72
exec 9>"$base/incoming/deploy.lock"
flock -w 900 9
archive=$(mktemp "$base/incoming/upload.XXXXXX.tar.gz")
stage=$(mktemp -d "$base/releases/.incoming.XXXXXX")
trap 'rm -f "$archive"; rm -rf "$stage"' EXIT
# The checked build is well below 10 MiB. Bound disk use on the SSH endpoint.
head -c 10485761 > "$archive"
[[ $(stat -c %s "$archive") -le 10485760 ]] || { echo 'Release exceeds 10 MiB.' >&2; exit 65; }
python3 - "$archive" "$stage" <<'PY'
import pathlib, sys, tarfile
with tarfile.open(sys.argv[1], 'r:gz') as archive:
    members = archive.getmembers()
    if len(members) > 1000 or sum(m.size for m in members) > 25 * 1024 * 1024:
        raise SystemExit('Release contents exceed the upload limits.')
    for member in members:
        path = pathlib.PurePosixPath(member.name)
        name = str(path)
        allowed = name in {'package.json', 'package-lock.json', 'src', 'fixtures', 'catalog', 'web', 'web/dist'} or name.startswith(('src/', 'fixtures/', 'catalog/', 'web/dist/'))
        if path.is_absolute() or '..' in path.parts or not allowed or not (member.isfile() or member.isdir()):
            raise SystemExit('Unexpected release path or file type.')
    archive.extractall(sys.argv[2], members=members, filter='data')
for name in ['package.json', 'package-lock.json', 'src/server.mjs', 'web/dist/index.html', 'fixtures/resources.json']:
    if not (pathlib.Path(sys.argv[2]) / name).is_file():
        raise SystemExit('Release is missing required application files.')
PY
if [[ -d "$base/releases/$release_sha" ]]; then
  cmp "$archive" "$base/releases/$release_sha/.release.tar.gz" || { echo 'A different archive already exists for this commit.' >&2; exit 65; }
else
  (
    cd "$stage"
    npm ci --omit=dev --ignore-scripts --no-audit --no-fund
  )
  mv "$archive" "$stage/.release.tar.gz"
  chmod -R u=rwX,g=rX,o= "$stage"
  mv "$stage" "$base/releases/$release_sha"
fi
sudo -n /usr/local/sbin/ava-first-72-activate "$release_sha"
