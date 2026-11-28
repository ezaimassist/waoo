/**
 * Framing dei pacchetti: testo UTF-8 separato da 0xFF.
 * ATTENZIONE: NosTale reale cifra/codifica i pacchetti (login e world diversi).
 * Qui c'è solo il framing; per l'emulatore reale va aggiunto un `Codec` dedicato.
 */
export const SEP = 0xff;

export interface Codec {
  encode(packet: string): Uint8Array;
  /** Aggiunge byte ricevuti e restituisce i pacchetti completi. */
  feed(chunk: Uint8Array): string[];
}

export class PlainCodec implements Codec {
  private buf: number[] = [];
  private dec = new TextDecoder();
  private enc = new TextEncoder();

  encode(packet: string): Uint8Array {
    const b = this.enc.encode(packet);
    const out = new Uint8Array(b.length + 1);
    out.set(b);
    out[b.length] = SEP;
    return out;
  }

  feed(chunk: Uint8Array): string[] {
    const out: string[] = [];
    for (const byte of chunk) {
      if (byte === SEP) { out.push(this.dec.decode(new Uint8Array(this.buf))); this.buf = []; }
      else this.buf.push(byte);
    }
    return out;
  }
}
