"""Offline design artifact checks, not SDK/runtime tests."""
import json, re, sqlite3
from pathlib import Path
base = Path(__file__).resolve().parents[1]
load = lambda p: json.loads((base/p).read_text())
features = load('schemas/features.json')
by = {x['id']:x for x in features}
assert len(by)==len(features)==20
def visit(i, seen):
    assert i in by and i not in seen, ('missing/cycle',i)
    for d in by[i]['requires']: visit(d, seen|{i})
for i in by: visit(i,set())
config=load('examples/nextjs-sqlite.config.json')
assert not config['enabled'] and config['providers']==['mock']
assert set(config['features'])==set(by)
for i,on in config['features'].items():
    if on: assert all(config['features'][d] for d in by[i]['requires'])
api=load('schemas/openapi.json')
def validate_refs(obj):
    if isinstance(obj,dict):
        if '$ref' in obj:
            path=obj['$ref']; assert path.startswith('#/')
            v=api
            for key in path[2:].split('/'): v=v[key]
        for v in obj.values():validate_refs(v)
    elif isinstance(obj,list):
        for v in obj:validate_refs(v)
validate_refs(api)
db=sqlite3.connect(':memory:')
db.executescript((base/'storage/sqlite/migrations/001_initial.sql').read_text())
assert db.execute('PRAGMA integrity_check').fetchone()==('ok',)
assert db.execute('PRAGMA foreign_key_check').fetchall()==[]
db.executemany('INSERT INTO ucs_tenants(id) VALUES (?)',[('a',),('b',)])
db.execute("INSERT INTO ucs_provider_accounts VALUES ('a','acc','mock','Mock','{}',1,1,'ref-a')")
db.execute("INSERT INTO ucs_provider_accounts VALUES ('b','acc','mock','Mock','{}',1,1,'ref-b')")
sql="INSERT INTO ucs_messages(tenant_id,id,actor_id,account_id,account_version,sender_snapshot,purpose,content_json,idempotency_key,request_hash,created_at) VALUES (?,?,?,?,1,'mock','transactional','{}',?,'hash','2026-12-26T00:00:00Z')"
db.execute(sql,('a','m','admin','acc','k'))
db.execute(sql,('b','m','admin','acc','k'))
def blocked(statement,args):
    try: db.execute(statement,args)
    except sqlite3.IntegrityError: return
    raise AssertionError('constraint did not reject')
blocked(sql,('a','m2','admin','acc','k'))
db.execute(sql,('a','a-only','admin','acc','k2'))
blocked("INSERT INTO ucs_recipients VALUES (?,?,?,?,?,?,?)",('b','r','a-only','+989000000000','queued',None,'2026-12-26T00:00:00Z'))
db.execute("INSERT INTO ucs_recipients VALUES (?,?,?,?,?,?,?)",('a','r','m','+989000000000','queued',None,'2026-12-26T00:00:00Z'))
blocked("INSERT INTO ucs_recipients VALUES (?,?,?,?,?,?,?)",('a','r2','m','+989000000000','queued',None,'2026-12-26T00:00:00Z'))
db.execute("INSERT INTO ucs_queue(tenant_id,id,recipient_id,phase,due_at) VALUES ('a','q','r','ready','2026-12-26T00:00:00Z')")
blocked("INSERT INTO ucs_queue(tenant_id,id,recipient_id,phase,due_at) VALUES (?,?,?,?,?)",('b','q','r','ready','2026-12-26T00:00:00Z'))
assert not db.execute('PRAGMA foreign_key_check').fetchall()
tables=db.execute("SELECT count(*) FROM sqlite_master WHERE type='table' AND name LIKE 'ucs_%'").fetchone()[0]
markdown_files = [
    *base.glob('*.md'),
    *(base / 'docs').glob('*.md'),
    *(base / 'examples').glob('*.md'),
    *(base / 'packages').glob('*/README.md'),
]
for doc in markdown_files:
    for dest in re.findall(r'\[\[([^\]|#]+)(?:[^\]]*)\]\]',doc.read_text()):
        # Obsidian path, relative or vault root, or unique basename.
        options=[doc.parent/(dest+'.md'),base/(dest+'.md')]+[p for p in markdown_files if p.name == Path(dest).name+'.md']
        assert any(p.exists() for p in options),(doc,dest)
print(f'PASS: {len(by)} feature DAG/config, OpenAPI local references, {tables} SQL tables, integrity/FK, tenant/idempotency/recipient constraints, Obsidian wiki links.')
