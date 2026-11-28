"""Scheda di anteprima etichettata: python3 sheet.py archivio.NOS out.png [da] [quante] [cella]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageDraw
from nosx import read_nt
from sprite import parse_entry, to_image

arch, out = sys.argv[1], sys.argv[2]
start = int(sys.argv[3]) if len(sys.argv) > 3 else 0
count = int(sys.argv[4]) if len(sys.argv) > 4 else 60
cell = int(sys.argv[5]) if len(sys.argv) > 5 else 120
_, ents = read_nt(arch)
minid = int(os.environ.get('MINID', 0)); maxid = int(os.environ.get('MAXID', 1 << 30)); ents = [x for x in ents if minid <= x['id'] <= maxid]
cols = 12; rows = (count + cols - 1) // cols
sheet = Image.new('RGBA', (cols * cell, rows * (cell + 14)), (70, 70, 70, 255)); d = ImageDraw.Draw(sheet)
k = 0
for x in ents[start:]:
    fr = parse_entry(x['raw'])
    if not fr: continue
    w, h, ax, ay, px = fr[0]
    im = to_image(w, h, px); im.thumbnail((cell, cell), Image.NEAREST if max(w, h) < cell else Image.LANCZOS)
    cx, cy = (k % cols) * cell, (k // cols) * (cell + 14)
    sheet.paste(im, (cx + (cell - im.width) // 2, cy + 14 + (cell - im.height) // 2), im)
    d.text((cx + 2, cy + 1), '%d x%d' % (x['id'], len(fr)), fill=(255, 255, 0, 255))
    k += 1
    if k >= count: break
sheet.save(out)
