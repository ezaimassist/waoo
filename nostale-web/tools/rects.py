"""Trova i rettangoli degli elementi di un atlante UI (componenti connesse sul canale alpha): python3 rects.py atlante.png out.png [min_area]"""
import sys, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

def find_rects(im, min_area=150, grow=2):
    a = np.array(im.convert('RGBA'))[:, :, 3] > 24
    if grow: a = ndimage.binary_dilation(a, iterations=grow)
    lab, n = ndimage.label(a)
    out = []
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        y, x = sl
        w, h = x.stop - x.start, y.stop - y.start
        if w * h >= min_area: out.append((x.start + grow, y.start + grow, w - 2 * grow, h - 2 * grow))
    return sorted(out, key=lambda r: (r[1] // 20, r[0]))

if __name__ == '__main__':
    im = Image.open(sys.argv[1]).convert('RGBA')
    rs = find_rects(im, int(sys.argv[3]) if len(sys.argv) > 3 else 150)
    sc = 2
    bg = Image.new('RGBA', im.size, (110, 90, 130, 255)); bg.alpha_composite(im)
    v = bg.resize((im.width * sc, im.height * sc), Image.NEAREST); d = ImageDraw.Draw(v)
    for k, (x, y, w, h) in enumerate(rs):
        d.rectangle([x * sc, y * sc, (x + w) * sc, (y + h) * sc], outline=(255, 255, 0, 255))
        d.text((x * sc + 2, y * sc + 1), str(k), fill=(255, 255, 255, 255))
    v.save(sys.argv[2])
    for k, r in enumerate(rs): print(k, r)
