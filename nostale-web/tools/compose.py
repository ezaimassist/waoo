"""Composizione dei personaggi a strati. Carica sprite da NSpp per id."""
import sys, os, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
from nosx import read_nt
from sprite import parse_entry, to_image

class Pool:
    def __init__(self, folder):
        self.folder = folder; self.files = {}
    def entry(self, sid):
        idx = (sid >> 11) & 0x1f
        if idx not in self.files:
            _, ents = read_nt(os.path.join(self.folder, 'NSppData%02X.NOS' % idx))
            self.files[idx] = {x['id']: x['raw'] for x in ents}
        raw = self.files[idx].get(sid)
        return parse_entry(raw) if raw else None

def draw(canvas, origin, pool, sid, frame=0, sign=-1):
    fr = pool.entry(sid)
    if not fr: return False
    w, h, ax, ay, px = fr[min(frame, len(fr) - 1)]
    im = to_image(w, h, px)
    canvas.alpha_composite(im, (int(origin[0] + sign * ax), int(origin[1] + sign * ay)))
    return True
