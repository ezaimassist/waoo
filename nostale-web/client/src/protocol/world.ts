import { Region, decodeText, encodeText } from "./text";

/**
 * Cifrario del world server (NosCore.Networking WorldEncoder/WorldDecoder, lato client).
 *
 * client -> server
 *   1. pacchetto di sessione "<keepalive> <sessionId>": nibble per carattere, vedi sessionPacket()
 *   2. poi ogni pacchetto: [len][byte ^ 0xFF]... + 0xFF, cifrato con la chiave di sessione
 * server -> client
 *   blocchi [len][~byte x len] (max 0x7E), pacchetto chiuso da 0xFF
 */
const MAX_CHUNK = 0x7a;

/** "<keepalive> <session>" -> byte. Prima di conoscere la sessione il server usa questo schema. */
export function sessionPacket(text: string): Uint8Array {
  const nibbles = [...text].map((c) => (c === " " ? 1 : c.charCodeAt(0) - 0x30 + 4));
  const wire: number[] = [((0x80 | text.length) + 0x0f) & 0xff];
  for (let i = 0; i < nibbles.length; i += 2) {
    const low = i + 1 < nibbles.length ? nibbles[i + 1] : 0;
    wire.push((((nibbles[i] << 4) | low) + 0x0f) & 0xff);
  }
  wire.push(0x0e);
  return Uint8Array.from(wire);
}

/** Cifra un pacchetto di testo con la chiave di sessione (derivata dal sessionId). */
export function encryptWorldPacket(text: string, session: number, region: Region = Region.EN): Uint8Array {
  const plain = encodeText(text, region);
  const packed: number[] = [];
  for (let i = 0; i < plain.length; i += MAX_CHUNK) {
    const part = plain.subarray(i, i + MAX_CHUNK);
    packed.push(part.length);
    for (const b of part) packed.push(b ^ 0xff);
  }
  packed.push(0xff);
  const key = (session + 0x40) & 0xff;
  const kind = (session >> 6) & 3;
  return Uint8Array.from(packed, (b) => {
    switch (kind) {
      case 0: return (b + key) & 0xff;
      case 1: return (b - key) & 0xff;
      case 2: return ((b ^ 0xc3) + key) & 0xff;
      default: return ((b ^ 0xc3) - key) & 0xff;
    }
  });
}

export class WorldDecoder {
  private pending: number[] = [];
  constructor(private region: Region = Region.EN) {}

  /** Restituisce i pacchetti (testo in chiaro) completati dai byte ricevuti. */
  feed(chunk: Uint8Array): string[] {
    const out: string[] = [];
    for (const b of chunk) this.pending.push(b);
    let i = 0;
    let start = 0;
    let text: number[] = [];
    while (i < this.pending.length) {
      const b = this.pending[i];
      if (b === 0xff) {
        out.push(decodeText(Uint8Array.from(text), this.region));
        text = [];
        i++;
        start = i;
        continue;
      }
      if (i + b >= this.pending.length) break; // blocco incompleto: aspetta altri byte
      for (let k = 1; k <= b; k++) text.push(~this.pending[i + k] & 0xff);
      i += b + 1;
    }
    this.pending = this.pending.slice(start);
    return out;
  }
}
