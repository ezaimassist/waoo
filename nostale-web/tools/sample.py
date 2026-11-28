"""Campiona gli sprite di tutti gli archivi NSpp: python3 sample.py cartella out.png famiglia(0|1|2) passo"""
import sys, os, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageDraw
from nosx import read_nt
from sprite import parse_entry, to_image
d, out, fam, step = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
items = []
for p in sorted(glob.glob(os.path.join(d, 'NSppData[0-9A-F][0-9A-F].NOS'))):
    _, ents = read_nt(p)
    sel = [x for x in ents if (x['id'] >> 16) == fam]
    items += sel[::step]
cell, cols = 64, 22
rows = (len(items) + cols - 1) // cols
sh = Image.new('RGBA', (cols * cell, rows * (cell + 10)), (70, 70, 70, 255)); dr = ImageDraw.Draw(sh)
for k, x in enumerate(items):
    fr = parse_entry(x['raw'])
    if not fr: continue
    w, h, ax, ay, px = fr[0]
    im = to_image(w, h, px); im.thumbnail((cell, cell))
    cx, cy = (k % cols) * cell, (k // cols) * (cell + 10)
    sh.paste(im, (cx + (cell - im.width) // 2, cy + 10 + (cell - im.height) // 2), im)
    dr.text((cx + 1, cy), str(x['id']), fill=(255, 255, 0, 255))
sh.save(out); print(len(items), sh.size)
