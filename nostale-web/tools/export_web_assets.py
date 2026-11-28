"""Esporta in client/public/nos (IGNORATA da git: asset Gameforge) gli sprite e gli atlanti UI usati dal client.
Uso: python3 -I tools/export_web_assets.py <cartella con i .NOS> <cartella client/public/nos> <cartella parser (mappe)> [skin mostri, es. 24,30,7]"""
import sys, os, json, shutil
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from compose import Pool
from sprite import to_image
from nosx import read_nt
from PIL import Image
import struct

src, dst = sys.argv[1], sys.argv[2]
parser_dir = sys.argv[3]
skins = [int(x) for x in (sys.argv[4] if len(sys.argv) > 4 else '24,30,7').split(',')]
os.makedirs(dst + '/sprites', exist_ok=True); os.makedirs(dst + '/ui', exist_ok=True)
pool = Pool(src)

# Indice di posa: 1 = in piedi, vista 3/4 (stesso indice per corpo, testa e capelli; verificato a occhio).
POSE = 1
LAYERS = {
    'body.m': 131072 + POSE,   # tuta grigia di base (primo gruppo dei corpi 0x20000+)
    'head.m': 4000 + POSE,
    'hair.A': 34116 + POSE,   # coda
    'hair.B': 34000 + POSE,   # codini
}
meta = {}
for name, sid in LAYERS.items():
    fr = pool.entry(sid)
    w, h, ax, ay, px = fr[0]
    to_image(w, h, px).save(f'{dst}/sprites/{name}.png')
    meta[name] = {'id': sid, 'w': w, 'h': h, 'ax': ax, 'ay': ay, 'frames': len(fr)}
json.dump(meta, open(dst + '/sprites.json', 'w'), indent=1)

# Atlanti UI (NStpuData_UK): selezione/creazione personaggio.
def tex(r):
    w, h = struct.unpack_from('<HH', r, 0)
    if len(r) == 8 + w * h * 4: return Image.frombuffer('RGBA', (w, h), r[8:], 'raw', 'BGRA', 0, 1)
    return to_image(w, h, r[8:8 + w * h * 2])   # variante a 16 bit (ARGB4444)
for fname, eid, out in [('NStpuData_UK03.NOS', 1593835571, 'select'), ('NStpuData_UK00.NOS', 1593835572, 'create')]:
    _, ents = read_nt(os.path.join(src, fname))
    r = next(x['raw'] for x in ents if x['id'] == eid)
    tex(r).save(f'{dst}/ui/{out}.png')
print('esportati', len(meta), 'sprite e 2 atlanti in', dst)

# Mappe: tutte le griglie di camminabilità (stessi file che legge il server) + nomi inglesi.
os.makedirs(dst + '/maps', exist_ok=True)
for f in os.listdir(os.path.join(parser_dir, 'map')):
    shutil.copy(os.path.join(parser_dir, 'map', f), f'{dst}/maps/{f}.bin')
mnames = {}
for line in open(os.path.join(parser_dir, '_code_uk_MapIDData.txt'), encoding='latin-1').read().replace('\r', '\n').split('\n'):
    k = line.split('\t')
    if len(k) >= 2: mnames[k[0]] = k[1]
maps = {}
for line in open(os.path.join(parser_dir, 'MapIDData.dat'), encoding='latin-1').read().replace('\r', '\n').split('\n'):
    t = line.split()
    if len(t) >= 5 and t[0].isdigit() and t[1].isdigit():
        for mid in range(int(t[0]), int(t[1]) + 1): maps[mid] = mnames.get(t[4], '')
json.dump(maps, open(dst + '/maps.json', 'w'))
print('mappe:', len(os.listdir(dst + '/maps')), 'griglie,', len(maps), 'nomi')

# Mostri/NPC: NSmp, id sprite = skin*8 + direzione. Per ogni (skin, direzione) una striscia con tutti i frame dell'animazione.
os.makedirs(dst + '/mobs', exist_ok=True)
from sprite import parse_entry
mobs = {}
SKIP_MOBS = bool(os.environ.get('SKIP_MOBS'))   # le skin richiedono molti minuti: SKIP_MOBS=1 per rigenerare solo il resto
for fname in ([] if SKIP_MOBS else sorted(os.listdir(src))):
    if not (fname.startswith('NSmpData') and len(fname) == 14): continue
    _, ents = read_nt(os.path.join(src, fname))
    for x in ents:
        fr = parse_entry(x['raw'])
        if not fr: continue
        sk, d = divmod(x['id'], 8)
        W = sum(f[0] for f in fr); H = max(f[1] for f in fr)
        strip = Image.new('RGBA', (W, H)); ox = 0; meta = []
        for w, h, ax, ay, px in fr:
            strip.paste(to_image(w, h, px), (ox, 0)); meta.append([ox, w, h, ax, ay]); ox += w
        strip.save(f'{dst}/mobs/{sk}_{d}.png')
        mobs.setdefault(str(sk), {})[str(d)] = meta
if not SKIP_MOBS:
    json.dump(mobs, open(dst + '/mobs.json', 'w'))
    print('skin esportate:', len(mobs))

# Terreno: una texture reale del mondo (NStpData03, id 419: erba, 128x128, 32 bit) per riempire la mappa.
_, ents = read_nt(os.path.join(src, 'NStpData03.NOS'))
r = next(x['raw'] for x in ents if x['id'] == 419)
tex(r).save(dst + '/ground.png')
print('mappe: 1; mostri (skin):', skins, '; terreno ok')

# Elenco mostri: vnum -> skin (SETTING[0] di monster.dat) e nome inglese (file lingua UK).
names = {}
for line in open(os.path.join(parser_dir, '_code_uk_monster.txt'), encoding='latin-1').read().replace('\r', '\n').split('\n'):
    k = line.split('\t')
    if len(k) >= 2: names[k[0]] = k[1]
monsters = {}
cur = None
for line in open(os.path.join(parser_dir, 'monster.dat'), encoding='latin-1').read().split('\n'):
    t = [x for x in line.split('\t') if x != '']
    if len(t) >= 2 and t[0] == 'VNUM': cur = int(t[1]); monsters[cur] = {'skin': 0, 'name': ''}
    elif cur is not None and len(t) >= 2 and t[0] == 'NAME': monsters[cur]['name'] = names.get(t[1], '')
    elif cur is not None and len(t) >= 2 and t[0] == 'SETTING': monsters[cur]['skin'] = int(t[1])
json.dump(monsters, open(dst + '/monsters.json', 'w'))
print('monsters.json:', len(monsters), 'vnum')

# Oggetti: nome inglese, tasca, prezzo, tipo/sottotipo, slot equipaggiamento, livello minimo, id icona (INDEX[4] -> NSipData).
inames = {}
for line in open(os.path.join(parser_dir, '_code_uk_Item.txt'), encoding='latin-1').read().replace('\r', '\n').split('\n'):
    k = line.split('\t')
    if len(k) >= 2: inames[k[0]] = k[1]
items, cur = {}, None
for line in open(os.path.join(parser_dir, 'Item.dat'), encoding='latin-1').read().split('\n'):
    t = [x for x in line.split('\t') if x != '']
    if not t: continue
    if t[0] == 'VNUM' and len(t) >= 3: cur = int(t[1]); items[cur] = {'price': int(t[2]), 'name': '', 'icon': cur, 'pocket': 1, 'type': 0, 'sub': 0, 'eq': 0, 'lvl': 0}
    elif cur is None: continue
    elif t[0] == 'NAME' and len(t) >= 2: items[cur]['name'] = inames.get(t[1], '').replace('^', ' ')
    elif t[0] == 'INDEX' and len(t) >= 6:
        items[cur].update({'pocket': int(t[1]), 'type': int(t[2]), 'sub': int(t[3]), 'eq': int(t[4]), 'icon': int(t[5])})
    elif t[0] == 'LEVEL' and len(t) >= 2: items[cur]['lvl'] = int(t[1])
json.dump(items, open(dst + '/items.json', 'w'))
# Icone: NSipData, una per file (gli oggetti che il giocatore vede sono pochi: il client le carica su richiesta).
os.makedirs(dst + '/icons', exist_ok=True)
_, ents = read_nt(os.path.join(src, 'NSipData.NOS'))
n = 0
for x in ents:
    fr = parse_entry(x['raw'])
    if fr:
        w, h, ax, ay, px = fr[0]; to_image(w, h, px).save(f"{dst}/icons/{x['id']}.png"); n += 1
print('oggetti:', len(items), '; icone:', n)
