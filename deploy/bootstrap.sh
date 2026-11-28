#!/usr/bin/env bash
# One-time administrator setup, run from an uploaded copy of deploy/.
# Argument 1: existing authorized server env file. Argument 2: deployment public key.
set -euo pipefail
umask 077
[[ $EUID -eq 0 && $# -eq 2 ]] || { echo 'Run as root with credential source and public key paths.' >&2; exit 64; }
deploy_dir=$(cd "$(dirname "$0")" && pwd)
base=/srv/ava-first-72
getent group ava-first-72 >/dev/null || groupadd --system ava-first-72
id ava-first-72 >/dev/null 2>&1 || useradd --system --gid ava-first-72 --home-dir /nonexistent --shell /usr/sbin/nologin ava-first-72
id ava72-deploy >/dev/null 2>&1 || useradd --system --gid ava-first-72 --home-dir "$base/deploy-home" --create-home --shell /bin/bash ava72-deploy
install -d -m 755 "$base"
install -d -m 750 -o ava72-deploy -g ava-first-72 "$base/releases"
install -d -m 700 -o ava72-deploy -g ava-first-72 "$base/incoming" "$base/deploy-home"
install -d -m 700 -o ava72-deploy -g ava-first-72 "$base/deploy-home/.ssh"
install -d -m 750 -o root -g www-data /etc/ava-first-72

# Extract only the previously authorized key. No other receptionist settings are imported.
/usr/bin/node --input-type=module - "$1" <<'JS'
import { readFileSync, writeFileSync, existsSync, chmodSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
const key = parseEnv(readFileSync(process.argv[2], 'utf8')).OPENAI_API_KEY?.trim();
if (!key || !/^[A-Za-z0-9_-]+$/.test(key)) throw new Error('Authorized OpenAI key is missing or malformed.');
writeFileSync('/etc/ava-first-72/runtime.env', `OPENAI_API_KEY=${key}\nPORT=3072\nCATALOG_BACKEND=fixture\nAVA_PUBLIC_ORIGIN=https://projects.nullcorp.dev\nOPENAI_VOICE_API=live\nOPENAI_LIVE_MODEL=gpt-live-1.1\nOPENAI_BACKEND_MODEL=gpt-6-sol\n`, { mode: 0o600 });
chmodSync('/etc/ava-first-72/runtime.env', 0o600);
if (!existsSync('/etc/ava-first-72/testing.htpasswd')) {
  const password = randomBytes(24).toString('base64url');
  const hash = spawnSync('openssl', ['passwd', '-6', '-stdin'], { input: password + '\n', encoding: 'utf8' });
  if (hash.status !== 0) throw new Error('Unable to hash testing password.');
  writeFileSync('/etc/ava-first-72/testing.htpasswd', `michael:${hash.stdout.trim()}\n`, { mode: 0o640 });
  writeFileSync('/etc/ava-first-72/testing-access.txt', `URL: https://projects.nullcorp.dev/ava-first-72/\nUsername: michael\nPassword: ${password}\n`, { mode: 0o600 });
}
console.log('Configured the authorized OpenAI credential and private testing login. Values omitted.');
JS
chown root:www-data /etc/ava-first-72/testing.htpasswd
chmod 640 /etc/ava-first-72/testing.htpasswd
public_key=$(cat "$2")
[[ $public_key =~ ^ssh-ed25519\ [A-Za-z0-9+/=]+(\ .*)?$ ]] || exit 64
printf 'restrict,command="/usr/local/bin/ava-first-72-upload" %s\n' "$public_key" > "$base/deploy-home/.ssh/authorized_keys"
chown ava72-deploy:ava-first-72 "$base/deploy-home/.ssh/authorized_keys"
chmod 600 "$base/deploy-home/.ssh/authorized_keys"
install -m 755 "$deploy_dir/upload.sh" /usr/local/bin/ava-first-72-upload
install -m 755 "$deploy_dir/activate.sh" /usr/local/sbin/ava-first-72-activate
printf 'ava72-deploy ALL=(root) NOPASSWD: /usr/local/sbin/ava-first-72-activate *\n' > /etc/sudoers.d/ava-first-72
chmod 440 /etc/sudoers.d/ava-first-72
visudo -cf /etc/sudoers.d/ava-first-72
install -m 644 "$deploy_dir/ava-first-72.service" /etc/systemd/system/ava-first-72.service
systemctl daemon-reload
systemctl enable ava-first-72.service
install -m 644 "$deploy_dir/nginx-location.conf" /etc/nginx/snippets/ava-first-72.conf
python3 - <<'PY'
from pathlib import Path
import datetime, shutil
path = Path('/etc/nginx/sites-available/nullcorp-projects')
text = path.read_text()
include = '    include /etc/nginx/snippets/ava-first-72.conf;\n'
if include not in text:
    anchor = 'server {\n    listen 443 ssl;\n    server_name projects.nullcorp.dev;\n'
    if text.count(anchor) != 1:
        raise SystemExit('Unexpected Nginx server block. Refusing automatic edit.')
    backup = Path('/etc/ava-first-72') / ('nginx-before-' + datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ') + '.conf')
    shutil.copy2(path, backup)
    backup.chmod(0o600)
    path.write_text(text.replace(anchor, anchor + '\n' + include, 1))
    print('Added the isolated Ava location; existing Nginx config backed up.')
PY
nginx -t
systemctl reload nginx
echo 'Ava VPS setup ready for its first checked release.'
