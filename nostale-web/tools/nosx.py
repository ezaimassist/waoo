"""Lettura degli archivi "NT Data" di NosTale (formato visto in NosCore.ParserInputGenerator)."""
import struct, zlib, sys

def read_nt(path):
    b = open(path, 'rb').read()
    assert b[:7] == b'NT Data', 'non è un archivio NT Data'
    count = struct.unpack_from('<i', b, 16)[0]
    out = []
    # La tabella (id, offset) parte a 21 o 20 a seconda della versione: vince la variante con offset crescenti e validi.
    def plausible(start):
        offs = [struct.unpack_from('<ii', b, start + i * 8)[1] for i in range(min(count, 50))]
        return all(0 < o < len(b) for o in offs) and offs == sorted(offs)
    start = 21 if plausible(21) else 20
    for i in range(count):
        eid, off = struct.unpack_from('<ii', b, start + i * 8)
        head, size, csize = struct.unpack_from('<iii', b, off)   # head: 4 byte non ancora decodificati
        flag = b[off + 12]
        data = b[off + 13: off + 13 + csize]
        if flag == 1:
            try:
                raw = zlib.decompressobj().decompress(data) if csize else b''
            except zlib.error:
                raw = None
        else:
            raw = data  # flag 0: dati non compressi
        out.append(dict(id=eid, off=off, head=head, size=size, csize=csize, flag=flag, raw=raw))
    return b, out

if __name__ == '__main__':
    b, ents = read_nt(sys.argv[1])
    print(path := sys.argv[1], 'voci:', len(ents), 'header:', b[:32].hex(' '))
    for e in ents[:int(sys.argv[2]) if len(sys.argv) > 2 else 8]:
        r = e['raw']
        print(e['id'], 'head=%d size=%d csize=%d flag=%d' % (e['head'], e['size'], e['csize'], e['flag']),
              'raw=%s' % (len(r) if r is not None else 'ERR'), (r[:24].hex(' ') if r else ''))
