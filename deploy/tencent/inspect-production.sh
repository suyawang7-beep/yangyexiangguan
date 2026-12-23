#!/usr/bin/env bash
# Read-only inspection of Tencent Cloud Lighthouse production environment.
# Never modifies files, database, configuration, or service state.
set -euo pipefail

hostname
for service in buzhi-production.service buzhi-stage.service buzhi-staging.service; do
  systemctl show "$service" -p Id -p ActiveState -p WorkingDirectory || true
done
readlink -f /opt/buzhi-production/current
sudo -n ls -ld /opt/buzhi-production/current /var/lib/buzhi-production /var/lib/buzhi-production/assets
sudo -n stat -c '%n size=%s owner=%U:%G mode=%a' /var/lib/buzhi-production/island.sqlite /etc/buzhi-production.env
df -h /var/lib/buzhi-production /opt/buzhi-production /var/backups
if test -d /opt/buzhi-production/current/.git; then
  git -c safe.directory=/opt/buzhi-production/current -C /opt/buzhi-production/current rev-parse HEAD
fi
sha256sum /opt/buzhi-production/current/server/index.mjs /opt/buzhi-production/current/ui-preview/resident.html /opt/buzhi-production/current/admin/index.html /opt/buzhi-production/current/index.html
curl --fail --silent --show-error --include http://127.0.0.1:14179/health

mainpid=$(systemctl show buzhi-production.service --property=MainPID --value)
sudo -n python3 - "$mainpid" <<'PY'
import json, os, pathlib, sqlite3, sys
allowed = ['NODE_ENV', 'HOST', 'PORT', 'DB_PATH', 'ASSET_DIR', 'RAILWAY_GIT_COMMIT_SHA', 'ENABLE_WINTER_COMMERCE', 'LONG_TERM_OPERATIONS']
config = pathlib.Path('/etc/buzhi-production.env')
values = {}
for line in config.read_text().splitlines():
    if line.strip() and not line.lstrip().startswith('#') and '=' in line:
        key, value = line.split('=', 1)
        values[key.strip()] = value.strip().strip('"\'')
print('Config paths:', json.dumps({k: values.get(k) for k in allowed}))
print('Config admin token >=32 chars:', len(values.get('ADMIN_TOKEN', '')) >= 32)
if int(sys.argv[1]):
    entries = pathlib.Path('/proc/' + sys.argv[1] + '/environ').read_bytes().split(b'\0')
    running = dict(e.decode().split('=', 1) for e in entries if b'=' in e)
    print('Running paths:', json.dumps({k: running.get(k) for k in allowed}))
    print('Running admin token >=32 chars:', len(running.get('ADMIN_TOKEN', '')) >= 32)

db = sqlite3.connect('file:/var/lib/buzhi-production/island.sqlite?mode=ro', uri=True)
try:
    print('SQLite database location:', db.execute('PRAGMA database_list').fetchall())
    print('SQLite quick_check:', db.execute('PRAGMA quick_check').fetchall())
    print('SQLite foreign key errors:', len(db.execute('PRAGMA foreign_key_check').fetchall()))
    print('SQLite journal mode:', db.execute('PRAGMA journal_mode').fetchone()[0])
    tables = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    for table in ['users', 'ledger', 'draws', 'checkins', 'island_mail', 'island_items']:
        print('Record count:', table, db.execute('SELECT count(*) FROM ' + table).fetchone()[0] if table in tables else 'table absent')
    winter_tables = sorted(t for t in tables if t.startswith('winter_'))
    print('Winter tables:', json.dumps({t: db.execute('SELECT count(*) FROM ' + t).fetchone()[0] for t in winter_tables}))
finally:
    db.close()

for folder in ['/var/backups/buzhi-production', '/var/lib/buzhi-production/backups']:
    p = pathlib.Path(folder)
    print('Backup directory:', folder, 'exists=' + str(p.exists()))
    if p.exists():
        for f in sorted(p.iterdir(), key=lambda f: f.stat().st_mtime, reverse=True)[:8]:
            print('Backup entry:', f.name, 'bytes=' + str(f.stat().st_size))
PY
