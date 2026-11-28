"""Classifica le voci di un archivio NT Data e (opz.) salva una scheda di anteprima: python3 scan.py archivio.NOS [scheda.png]"""
import sys, os, struct, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nosx import read_nt
from PIL import Image

def decode(r):
    """Prova i formati immagine noti. Ritorna (nome_formato, Image) o None."""
    if len(r) >= 13 and r[0] == 1:                      # icone: 13 byte + ARGB4444
        w, h = struct.unpack_from('<HH', r, 1)
        if w and h and len(r) == 13 + w * h * 2: return 'icon4444', argb4444(r[13:], w, h)
    if len(r) >= 8:                                      # texture: w,h,flag(4) + pixel
        w, h = struct.unpack_from('<HH', r, 0)
        if w and h:
            if len(r) == 8 + w * h * 4: return 'tex32', Image.frombuffer('RGBA', (w, h), r[8:], 'raw', 'BGRA', 0, 1)
            if len(r) == 8 + w * h * 2: return 'tex16', argb4444(r[8:], w, h)
    return None

def argb4444(px, w, h):
    im = Image.new('RGBA', (w, h)); d = im.load()
    for i in range(w * h):
        v = px[2 * i] | (px[2 * i + 1] << 8)
        d[i % w, i // w] = (((v >> 8) & 15) * 17, ((v >> 4) & 15) * 17, (v & 15) * 17, ((v >> 12) & 15) * 17)
    return im

if __name__ == '__main__':
    b, e = read_nt(sys.argv[1])
    kinds = collections.Counter(); imgs = []
    for x in e:
        r = x['raw']
        d = decode(r) if r else None
        kinds[d[0] if d else 'altro'] += 1
        if d: imgs.append((x['id'], d[1]))
    print(sys.argv[1].split('/')[-1], 'voci', len(e), dict(kinds))
    if len(sys.argv) > 2 and imgs:
        W, H = 1400, 900
        sheet = Image.new('RGBA', (W, H), (70, 70, 70, 255)); x = y = rowh = 0
        for i, im in imgs:
            t = im.copy(); t.thumbnail((200, 200))
            if x + t.width > W: x = 0; y += rowh + 4; rowh = 0
            if y + t.height > H: break
            sheet.paste(t, (x, y), t); x += t.width + 4; rowh = max(rowh, t.height)
        sheet.save(sys.argv[2])
