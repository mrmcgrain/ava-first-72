#!/usr/bin/env python3
"""Install a checksum-verified first private transit service on the Ava VPS.

Run as root. Existing application credentials are preserved and never printed.
The regular checked source deployment remains responsible for app activation.
"""
from pathlib import Path
from datetime import datetime, timezone
import argparse
import hashlib
import json
import os
import pwd
import shutil
import subprocess
import tarfile

p = argparse.ArgumentParser()
p.add_argument('--bundle', type=Path, required=True)
p.add_argument('--sha256', required=True)
args = p.parse_args()
if os.geteuid() != 0:
    raise SystemExit('Run this isolated service installation as root.')
target = Path('/srv/ava-first-72-transit')
if target.exists():
    raise SystemExit('Transit installation already exists. Review an explicit upgrade instead of overwriting it.')
pwd.getpwnam('ava-first-72')
runtime = Path('/etc/ava-first-72/runtime.env')
if not runtime.is_file():
    raise SystemExit('Existing Ava runtime configuration is required.')
h = hashlib.sha256()
with args.bundle.open('rb') as f:
    while block := f.read(1024*1024):
        h.update(block)
if h.hexdigest() != args.sha256:
    raise SystemExit('Service artifact checksum mismatch.')
stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
stage = target.with_name('.ava-first-72-transit-' + stamp)
stage.mkdir(mode=0o755)
with tarfile.open(args.bundle) as t:
    t.extractall(stage, filter='data')
unpack = stage / 'jre-unpack'
unpack.mkdir()
with tarfile.open(stage/'jre.tar.gz') as t:
    t.extractall(unpack, filter='data')
contents = list(unpack.iterdir())
if len(contents) != 1 or not (contents[0]/'bin/java').is_file():
    raise SystemExit('Unexpected Java runtime archive layout.')
contents[0].rename(stage/'jre')
unpack.rmdir()
(stage/'jre.tar.gz').unlink()
subprocess.run([str(stage/'jre/bin/java'), '-version'], check=True)
stage.rename(target)
unit = Path('/etc/systemd/system/ava-first-72-transit.service')
shutil.copyfile(target/'ava-first-72-transit.service', unit)
unit.chmod(0o644)
backup = runtime.with_name('runtime.before-transit-' + stamp + '.env')
shutil.copy2(runtime, backup)
backup.chmod(0o600)
lines = [line for line in runtime.read_text().splitlines() if not line.startswith(('AVA_TRANSIT_ENABLED=','AVA_TRANSIT_URL=','AVA_TRANSIT_DATA_DIR='))]
lines += ['AVA_TRANSIT_ENABLED=1','AVA_TRANSIT_URL=http://127.0.0.1:3082','AVA_TRANSIT_DATA_DIR=/srv/ava-first-72-transit/graph']
runtime.write_text('\n'.join(lines)+'\n')
runtime.chmod(0o600)
subprocess.run(['systemctl', 'daemon-reload'], check=True)
subprocess.run(['systemctl', 'enable', '--now', 'ava-first-72-transit.service'], check=True)
print(json.dumps({'installed': str(target), 'unit':unit.name, 'runtime_credentials':'preserved', 'app_restart':'deferred to checked source deployment'}))
