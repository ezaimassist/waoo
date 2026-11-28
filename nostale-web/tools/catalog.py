"""Cataloga le immagini riconoscibili di tutti gli archivi in una cartella -> catalog.json (solo intestazioni, veloce)."""
import sys, os, json, struct, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nosx import read_nt

def classify(r):
    if len(r) >= 13 and r[0] == 1:
        w, h = struct.unpack_from('<HH', r, 1)
        if w and h and len(r) == 13 + w * h * 2: return 'icon4444', w, h
    if len(r) >= 8:
        w, h = struct.unpack_from('<HH', r, 0)
        if w and h and len(r) == 8 + w * h * 4: return 'tex32', w, h
        if w and h and len(r) == 8 + w * h * 2: return 'tex16', w, h
    return None

cat = {}
for p in sorted(glob.glob(os.path.join(sys.argv[1], '*.NOS'))):
    name = os.path.basename(p)
    try: _, ents = read_nt(p)
    except Exception as ex: print(name, 'ERR', str(ex)[:60]); continue
    rows = []
    for x in ents:
        if x['raw']:
            c = classify(x['raw'])
            if c: rows.append([x['id'], *c])
    cat[name] = {'n': len(ents), 'img': rows}
    print(name, len(ents), len(rows), flush=True)
json.dump(cat, open(sys.argv[2], 'w'))
