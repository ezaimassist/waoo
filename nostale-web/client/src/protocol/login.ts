import { Region, decodeText, encodeText } from "./text";

/**
 * Cifrario del login server (NosCore.Networking LoginEncoder/LoginDecoder, lato client).
 *   client -> server: byte = ((char ^ 0xC3) + 0x0F) & 0xFF, terminatore '\n' (-> 0xD8)
 *   server -> client: byte = char + 0x0F, un pacchetto termina con 0x19
 */
export function encodeLoginPacket(text: string, region: Region = Region.EN, terminator = true): Uint8Array {
  const plain = encodeText(terminator ? text + "\n" : text, region);
  return plain.map((c) => ((c ^ 0xc3) + 0x0f) & 0xff);
}

export class LoginDecoder {
  private pending: number[] = [];
  constructor(private region: Region = Region.EN) {}

  /** Aggiunge byte ricevuti e restituisce i pacchetti completi (testo in chiaro). */
  feed(chunk: Uint8Array): string[] {
    const out: string[] = [];
    for (const b of chunk) {
      if (b === 0x19) {
        out.push(decodeText(Uint8Array.from(this.pending), this.region));
        this.pending = [];
      } else {
        this.pending.push((b - 0x0f) & 0xff);
      }
    }
    return out;
  }
}
