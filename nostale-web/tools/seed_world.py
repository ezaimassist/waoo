"""Semina mostri sulla mappa 1 (Nosville) del database NosCore, scegliendo celle camminabili dalla griglia.
Il database di NosCore parte senza mostri/NPC (servono packet.txt registrati da un altro server): questo li crea.
Uso: python3 tools/seed_world.py <file mappa 1 del parser> | psql ...   (stampa SQL)"""
import sys, struct, random

grid_file = sys.argv[1]
b = open(grid_file, 'rb').read()
w, h = struct.unpack_from('<HH', b, 0); g = b[4:]
walk = lambda x, y: 0 <= x < w and 0 <= y < h and g[y * w + x] == 0
random.seed(1)
CX, CY = 80, 114
# (vnum, quanti, raggio min, raggio max): mostri docili di livello 1-5 (24 liv.1, 25 liv.2, 26 liv.4, 30 liv.3)
PLAN = [(24, 8, 6, 20), (25, 6, 10, 26), (30, 5, 14, 30), (26, 4, 18, 34)]
rows, used, mid = [], set(), 100000
for vnum, n, r0, r1 in PLAN:
    placed = 0
    while placed < n:
        x, y = CX + random.randint(-r1, r1), CY + random.randint(-r1, r1)
        d = max(abs(x - CX), abs(y - CY))
        if r0 <= d <= r1 and walk(x, y) and (x, y) not in used:
            # almeno 2 celle di spazio libero attorno, per evitare mostri incastrati
            if all(walk(x + dx, y + dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1)):
                used.add((x, y)); mid += 1; placed += 1
                rows.append(f'({mid}, false, 1, {x}, {y}, {vnum}, {random.randint(0, 7)})')
print('DELETE FROM "MapMonster" WHERE "MapMonsterId" >= 100000;')
print('INSERT INTO "MapMonster" ("MapMonsterId","IsDisabled","MapId","MapX","MapY","VNum","Direction") VALUES\n' + ',\n'.join(rows) + ';')
