/** Region (ordine = enum RegionType di NosCore.Shared) e codepage usata per testo <-> byte. */
export enum Region { EN, DE, FR, IT, PL, ES, RU, CS, TR }

const LABEL: Record<Region, string> = {
  [Region.EN]: "windows-1252", [Region.ES]: "windows-1252", [Region.FR]: "windows-1252",
  [Region.DE]: "windows-1250", [Region.IT]: "windows-1250", [Region.PL]: "windows-1250", [Region.CS]: "windows-1250",
  [Region.TR]: "windows-1254", [Region.RU]: "windows-1251",
};

// Codepoint -> byte per i caratteri sopra 0x7F, ricavato una volta dal decoder del browser.
const reverse = new Map<string, Map<string, number>>();
function reverseTable(label: string): Map<string, number> {
  let t = reverse.get(label);
  if (!t) {
    t = new Map();
    const dec = new TextDecoder(label);
    for (let b = 0x80; b <= 0xff; b++) {
      const ch = dec.decode(new Uint8Array([b]));
      if (ch !== "�" && !t.has(ch)) t.set(ch, b);
    }
    reverse.set(label, t);
  }
  return t;
}

export function encodeText(s: string, region: Region = Region.EN): Uint8Array {
  const t = reverseTable(LABEL[region]);
  const out = new Uint8Array(s.length);
  let n = 0;
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    out[n++] = c < 0x80 ? c : (t.get(ch) ?? 0x3f); // non rappresentabile -> '?'
  }
  return out.subarray(0, n);
}

export function decodeText(b: Uint8Array, region: Region = Region.EN): string {
  return new TextDecoder(LABEL[region]).decode(b);
}
