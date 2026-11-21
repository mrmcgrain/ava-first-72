#!/usr/bin/env python3
"""Administrator setup for Ava's isolated catalog, never the receptionist DB.

Run after the checked application release is installed. Secrets stay in root-only
files and subprocess environments. Application import code runs as the Ava user.
"""
import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import time
from urllib.request import urlopen

NAME = 'ava-first-72-catalog'
DB = 'ava_first_72_catalog'
ADMIN = 'ava_catalog_admin'
ROOT = Path('/etc/ava-first-72')


def run(args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)


def sql(statement):
    result = subprocess.run(['docker','exec','-i',NAME,'psql','-X','-v','ON_ERROR_STOP=1','-U',ADMIN,'-d',DB], input=statement, text=True, capture_output=True)
    if result.returncode:
        raise RuntimeError('Catalog SQL operation failed. No credential-bearing output was logged.')
    return result.stdout


def health():
    with urlopen('http://127.0.0.1:3072/api/health',timeout=3) as r:
        return json.load(r)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('release')
    parser.add_argument('--activate-meals',action='store_true')
    args=parser.parse_args()
    if os.geteuid()!=0 or not re.fullmatch('[a-f0-9]{40}',args.release):
        raise SystemExit('Run as root with a full installed release SHA.')
    release=Path('/srv/ava-first-72/releases')/args.release
    if not (release/'src/resources/import-211.mjs').is_file():
        raise SystemExit('Checked catalog-capable application release is required.')
    access=ROOT/'catalog-access.json'
    if not access.exists():
        access.write_text(json.dumps({'admin_password':secrets.token_urlsafe(36),'reader_password':secrets.token_urlsafe(36)}))
        access.chmod(0o600)
    keys=json.loads(access.read_text())
    envfile=ROOT/'catalog-db.env'
    envfile.write_text(f'POSTGRES_DB={DB}\nPOSTGRES_USER={ADMIN}\nPOSTGRES_PASSWORD={keys["admin_password"]}\n')
    envfile.chmod(0o600)
    exists=subprocess.run(['docker','container','inspect',NAME],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode==0
    if not exists:
        # Use the already installed image by immutable local ID. Never pull or
        # operate on another application's PostgreSQL container or volume.
        image=run(['docker','image','inspect','postgres:17-alpine','--format','{{.Id}}'],capture_output=True,text=True).stdout.strip()
        run(['docker','run','-d','--name',NAME,'--pull=never','--restart=unless-stopped','--memory=384m','--cpus=1',
             '--publish','127.0.0.1:55472:5432','--env-file',str(envfile),
             '--mount','type=volume,source=ava-first-72-catalog,target=/var/lib/postgresql/data',
             '--health-cmd',f'pg_isready -U {ADMIN} -d {DB}','--health-interval=5s','--health-timeout=3s','--health-retries=12',image],stdout=subprocess.DEVNULL)
    else:
        info=json.loads(run(['docker','container','inspect',NAME],capture_output=True,text=True).stdout)[0]
        bindings=info['HostConfig']['PortBindings']
        if bindings!={'5432/tcp':[{'HostIp':'127.0.0.1','HostPort':'55472'}]}:
            raise RuntimeError('Existing Ava catalog container has unexpected network bindings.')
        run(['docker','start',NAME],stdout=subprocess.DEVNULL)
    for _ in range(40):
        if subprocess.run(['docker','exec',NAME,'pg_isready','-U',ADMIN,'-d',DB],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode==0:
            break
        time.sleep(1)
    else:
        raise RuntimeError('The isolated catalog database did not become ready.')
    backup=Path('/var/backups/ava-first-72');backup.mkdir(parents=True,exist_ok=True);backup.chmod(0o700)
    stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    dump=backup/f'catalog-before-import-{stamp}.sql'
    with dump.open('wb') as f: run(['docker','exec',NAME,'pg_dump','-U',ADMIN,'-d',DB],stdout=f)
    dump.chmod(0o600)
    admin_url=f'postgresql://{ADMIN}:{keys["admin_password"]}@127.0.0.1:55472/{DB}'
    env={**os.environ,'DATABASE_URL':admin_url}
    for script in ['import-211.mjs','import-meetings.mjs','import-public-contacts.mjs']:
        run(['runuser','-u','ava-first-72','--','/usr/bin/node',str(release/'src/resources'/script)],env=env)
    sql(f"DO $$ BEGIN IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='ava_luna') THEN CREATE ROLE ava_luna LOGIN PASSWORD '{keys['reader_password']}'; END IF; END $$;\n"
        f"REVOKE ALL ON DATABASE {DB} FROM PUBLIC; GRANT CONNECT ON DATABASE {DB} TO ava_luna; REVOKE ALL ON SCHEMA public FROM PUBLIC;\n"
        'GRANT USAGE ON SCHEMA luna211 TO ava_luna; GRANT SELECT ON ALL TABLES IN SCHEMA luna211 TO ava_luna;\n'
        'ALTER DEFAULT PRIVILEGES IN SCHEMA luna211 GRANT SELECT ON TABLES TO ava_luna;')
    if args.activate_meals:
        sql("UPDATE luna211.gates SET enabled=(key='meals');")
        runtime=ROOT/'runtime.env'
        previous=runtime.read_text()
        saved=ROOT/f'runtime-before-211-{stamp}.env';saved.write_text(previous);saved.chmod(0o600)
        lines=[s for s in previous.splitlines() if not s.startswith(('CATALOG_BACKEND=','DATABASE_URL='))]
        lines += ['CATALOG_BACKEND=211-postgres',f'DATABASE_URL=postgresql://ava_luna:{keys["reader_password"]}@127.0.0.1:55472/{DB}']
        runtime.write_text('\n'.join(lines)+'\n');runtime.chmod(0o600)
        dropin=Path('/etc/systemd/system/ava-first-72.service.d');dropin.mkdir(exist_ok=True)
        (dropin/'catalog.conf').write_text('[Unit]\nWants=docker.service\nAfter=docker.service\n')
        run(['systemctl','daemon-reload'])
        try:
            run(['systemctl','restart','ava-first-72'])
            for _ in range(25):
                try:
                    x=health()
                    if x.get('catalog')=='postgres_211_arizona' and x.get('fictional') is False and x.get('catalog_summary',{}).get('resource_count')==712 and x.get('catalog_summary',{}).get('enabled_gates')==['meals']:
                        print(json.dumps({'catalog':x['catalog'],'summary':x['catalog_summary'],'meeting_access':'disabled','backup':str(dump)}))
                        break
                except Exception:
                    pass
                time.sleep(1)
            else:
                raise RuntimeError('New catalog health check failed.')
        except Exception:
            runtime.write_text(previous);runtime.chmod(0o600)
            run(['systemctl','restart','ava-first-72'])
            raise RuntimeError('Catalog activation failed. Previous runtime configuration restored.') from None


if __name__=='__main__':
    try:main()
    except Exception:
        raise SystemExit('Catalog setup failed. Inspect the isolated Ava catalog setup; credential-bearing output was omitted.') from None
