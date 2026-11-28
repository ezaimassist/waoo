"""Decoder degli sprite multi-frame di NosTale (NSpp/NSmp/NSip): [N] + N*(w,h,ax,ay u16/i16, offset u32) + frame ARGB4444 grezzi."""
import struct
from PIL import Image

def parse_entry(r):
    """-> lista di (w, h, ax, ay, bytes_pixel) oppure None se non è uno sprite valido."""
    if not r: return None
    n = r[0]
    if n == 0 or len(r) < 1 + 12 * n: return None
    hdr = [struct.unpack_from('<HHhhI', r, 1 + i * 12) for i in range(n)]
    out = []
    for w, h, ax, ay, off in hdr:
        end = off + w * h * 2
        if w == 0 or h == 0 or off < 1 + 12 * n or end > len(r): return None
        out.append((w, h, ax, ay, r[off:end]))
    return out

def to_image(w, h, px):
    # ARGB4444 little endian -> RGBA, vettoriale con Pillow
    im = Image.frombuffer('RGBA', (w, h), px, 'raw', 'RGBA;4B', 0, 1) if False else None
    import array
    a = array.array('H'); a.frombytes(px)
    out = bytearray(w * h * 4)
    for i, v in enumerate(a):
        out[4*i] = ((v >> 8) & 15) * 17; out[4*i+1] = ((v >> 4) & 15) * 17; out[4*i+2] = (v & 15) * 17; out[4*i+3] = ((v >> 12) & 15) * 17
    return Image.frombytes('RGBA', (w, h), bytes(out))
