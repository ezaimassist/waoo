"""Contenuto del server privato (il DB di NosCore parte senza mostri, NPC e quasi senza portali).
Crea: portali a catena tra le prime mappe (andata e ritorno) e mostri con livello crescente per mappa.
Uso: python3 tools/seed_world.py <cartella mappe del parser> <monsters.tsv: vnum<TAB>livello<TAB>skin> > seed.sql"""
import sys, os, struct, random

map_dir, tsv = sys.argv[1], sys.argv[2]
random.seed(7)

def grid(mid):
    b = open(os.path.join(map_dir, str(mid)), 'rb').read()
    w, h = struct.unpack_from('<HH', b, 0)
    return w, h, b[4:]

_comp = {}
def main_component(mid, g):
    """Celle della componente camminabile più grande (BFS a 4 vicini), per non mettere portali/mostri su isole irraggiungibili."""
    if mid in _comp: return _comp[mid]
    w, h, c = g; seen = bytearray(w * h); best = set()
    for start in range(w * h):
        if c[start] != 0 or seen[start]: continue
        comp, stack = set(), [start]; seen[start] = 1
        while stack:
            k = stack.pop(); comp.add(k); x, y = k % w, k // w
            for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if 0 <= nx < w and 0 <= ny < h:
                    nk = ny * w + nx
                    if not seen[nk] and c[nk] == 0: seen[nk] = 1; stack.append(nk)
        if len(comp) > len(best): best = comp
    _comp[mid] = best
    return best

def free(g, x, y, r=1):
    w, h, c = g
    return all(0 <= x + dx < w and 0 <= y + dy < h and c[(y + dy) * w + x + dx] == 0 for dx in range(-r, r + 1) for dy in range(-r, r + 1))

def edge_cell(mid, g, side):
    """Cella libera (con 2 celle di margine, nella componente principale) il più vicino possibile al lato richiesto."""
    w, h, _ = g; comp = main_component(mid, g)
    cells = [(x, y) for y in range(2, h - 2) for x in range(2, w - 2) if (y * w + x) in comp and free(g, x, y, 2)]
    key = {'E': lambda p: (-p[0], abs(p[1] - h // 2)), 'W': lambda p: (p[0], abs(p[1] - h // 2)),
           'S': lambda p: (-p[1], abs(p[0] - w // 2)), 'N': lambda p: (p[1], abs(p[0] - w // 2))}[side]
    return min(cells, key=key)

def inward(g, x, y, side):
    """Punto di arrivo 3 celle all'interno rispetto al portale, se libero."""
    dx, dy = {'E': (-3, 0), 'W': (3, 0), 'S': (0, -3), 'N': (0, 3)}[side]
    return (x + dx, y + dy) if free(g, x + dx, y + dy, 0) else (x, y)

CHAIN = [1, 2, 3, 4, 5]                     # NosVille -> NosVille Meadows -> Mine Plains -> Sunny Meadows -> Fernon Outpost
LEVELS = {1: (1, 4), 2: (3, 8), 3: (6, 12), 4: (10, 16), 5: (14, 22)}
sql, pid = ['DELETE FROM "Portal" WHERE "PortalId" >= 1000;', 'DELETE FROM "MapMonster" WHERE "MapMonsterId" >= 100000;'], 1000
portal_cells = {m: [] for m in CHAIN}
for a, b in zip(CHAIN, CHAIN[1:]):
    ga, gb = grid(a), grid(b)
    pa = edge_cell(a, ga, 'E'); pb = edge_cell(b, gb, 'W')        # da a si esce a est, in b si entra da ovest
    ia, ib = inward(ga, *pa, 'E'), inward(gb, *pb, 'W')
    portal_cells[a].append(pa); portal_cells[b].append(pb)
    for (sm, sx, sy, dm, dx, dy) in [(a, *pa, b, *ib), (b, *pb, a, *ia)]:
        pid += 1
        sql.append(f'INSERT INTO "Portal" ("PortalId","DestinationMapId","DestinationX","DestinationY","IsDisabled","SourceMapId","SourceX","SourceY","Type") '
                   f'VALUES ({pid},{dm},{dx},{dy},false,{sm},{sx},{sy},-1);')

mobs = [tuple(int(v) for v in l.split('\t')) for l in open(tsv).read().split('\n') if l.strip()]
mid = 100000
for m in CHAIN:
    g = grid(m); lo, hi = LEVELS[m]
    pool = [v for v, lv, sk in mobs if lo <= lv <= hi and sk >= 10]
    if not pool: continue
    kinds = random.sample(pool, min(5, len(pool)))
    w, h, _ = g; comp = main_component(m, g)
    cells = [(x, y) for y in range(2, h - 2) for x in range(2, w - 2) if (y * w + x) in comp and free(g, x, y, 1)
             and all(abs(x - px) + abs(y - py) > 8 for px, py in portal_cells[m])]
    if m == 1: cells = [c for c in cells if abs(c[0] - 80) + abs(c[1] - 114) > 6]  # lascia libero l'arrivo in città
    random.shuffle(cells)
    rows = []
    for x, y in cells[: 26 if m > 1 else 23]:
        mid += 1
        rows.append(f'({mid}, false, {m}, {x}, {y}, {random.choice(kinds)}, {random.randint(0, 7)})')
    sql.append('INSERT INTO "MapMonster" ("MapMonsterId","IsDisabled","MapId","MapX","MapY","VNum","Direction") VALUES\n' + ',\n'.join(rows) + ';')
# NPC commercianti a NosVille (vnum e nomi ufficiali da monster.dat), con negozio e nessun dialogo:
# NosCore allora apre direttamente il negozio quando il giocatore parla con loro (npc_req -> n_inv).
SHOPS = [
    (305, (85, 111), [1002, 1003, 1005, 1006, 1008, 2024, 2025, 2027, 2081]),   # Malcolm Mix: pozioni, cibo, munizioni
    (301, (75, 111), [1, 2, 3, 8, 9, 12, 13, 14]),                            # Teoman Topp: armi e vestiti da avventuriero
]
sql += ['DELETE FROM "ShopItem" WHERE "ShopId" >= 1000;', 'DELETE FROM "Shop" WHERE "ShopId" >= 1000;', 'DELETE FROM "MapNpc" WHERE "MapNpcId" >= 200000;']
g1 = grid(1); comp1 = main_component(1, g1); w1 = g1[0]
npc_id, shop_id, item_id = 200000, 1000, 100000
for vnum, (tx, ty), items in SHOPS:
    cands = [(x, y) for y in range(ty - 6, ty + 7) for x in range(tx - 6, tx + 7) if (y * w1 + x) in comp1 and free(g1, x, y, 1)]
    x, y = min(cands, key=lambda c: abs(c[0] - tx) + abs(c[1] - ty))
    npc_id += 1; shop_id += 1
    sql.append(f'INSERT INTO "MapNpc" ("MapNpcId","Dialog","Effect","EffectDelay","IsDisabled","IsMoving","IsSitting","MapId","MapX","MapY","VNum","Direction") '
               f'VALUES ({npc_id},NULL,0,0,false,false,false,1,{x},{y},{vnum},2);')
    sql.append(f'INSERT INTO "Shop" ("ShopId","MapNpcId","MenuType","ShopType") VALUES ({shop_id},{npc_id},0,0);')
    for slot, iv in enumerate(items):
        item_id += 1
        sql.append(f'INSERT INTO "ShopItem" ("ShopItemId","Color","ItemVNum","Rare","ShopId","Slot","Type","Upgrade") VALUES ({item_id},0,{iv},0,{shop_id},{slot},0,0);')
    print(f'-- NPC {vnum} in ({x},{y}), negozio {shop_id} con {len(items)} oggetti', file=sys.stderr)
print('\n'.join(sql))
for m in CHAIN: print(f'-- mappa {m}: portali {portal_cells[m]}', file=sys.stderr)
