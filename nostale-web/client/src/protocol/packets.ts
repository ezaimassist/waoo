import { Region } from "./text";

export interface ChannelInfo { host: string; port: number; color: number; worldId: number; channelId: number; name: string }
export interface NsTeST { region: number; accountName: string; sessionId: number; channels: ChannelInfo[] }
export interface CharacterEntry { slot: number; name: string; gender: number; hairStyle: number; hairColor: number; class: number; level: number; heroLevel: number }

export const LOGIN_FAIL: Record<number, string> = {
  1: "Client obsoleto", 2: "Errore non gestito", 3: "Server in manutenzione", 4: "Account già connesso",
  5: "Account o password errati", 6: "Impossibile connettersi", 7: "Account bannato", 8: "Paese non consentito", 9: "Maiusc attivo",
};

export interface LoginParams {
  username: string;
  /** SHA-512 della password in esadecimale (maiuscolo o minuscolo). */
  passwordHash: string;
  region?: Region;
  version?: string;
  clientId?: string;
  md5?: string;
}

/** NoS0575: login "classico" con password hashata (vedi NosCore.Packets NoS0575Packet). */
export function buildNoS0575(p: LoginParams): string {
  const guid = p.clientId ?? crypto.randomUUID();
  return ["NoS0575", 0, p.username, p.passwordHash.toUpperCase(), guid, "00564F36", p.region ?? Region.EN,
    p.version ?? "0.9.3.3095", 0, p.md5 ?? "d41d8cd98f00b204e9800998ecf8427e"].join(" ");
}

/** `failc <tipo>` -> messaggio, altrimenti null. */
export function parseFailc(packet: string): { code: number; message: string } | null {
  const t = packet.split(" ");
  if (t[0] !== "failc") return null;
  const code = Number(t[1]);
  return { code, message: LOGIN_FAIL[code] ?? `Errore di login (${code})` };
}

/**
 * `NsTeST  <region> <account> [2] <coppie id/numero-pg x60> <sessionId> host:porta:colore:mondo.canale.nome ... -1:-1:-1:10000.10000.1`
 * Il sessionId è il token subito prima del primo server (il primo token con ':').
 */
export function parseNsTeST(packet: string): NsTeST | null {
  const t = packet.split(" ");
  if (t[0] !== "NsTeST") return null;
  const first = t.findIndex((x, i) => i > 2 && x.includes(":"));
  if (first < 3) return null;
  const channels: ChannelInfo[] = [];
  for (const entry of t.slice(first)) {
    const [host, port, color, rest] = entry.split(":");
    if (host === "-1") continue; // terminatore
    const m = /^(\d+)\.(\d+)\.(.*)$/.exec(rest ?? "");
    if (!m) continue;
    channels.push({ host, port: Number(port), color: Number(color), worldId: Number(m[1]), channelId: Number(m[2]), name: m[3] });
  }
  const t2 = t.filter((x, i) => i >= 1 && x !== "");
  return { region: Number(t2[0]), accountName: t2[1], sessionId: Number(t[first - 1]), channels };
}

/** `clist <slot> <nome> <?> <sesso> <capelli> <colore> <?> <classe> <livello> <livello eroe> ...` */
export function parseClist(packet: string): CharacterEntry | null {
  const t = packet.split(" ");
  if (t[0] !== "clist" || t.length < 11) return null;
  const n = (i: number) => Number(t[i]);
  return { slot: n(1), name: t[2], gender: n(4), hairStyle: n(5), hairColor: n(6), class: n(8), level: n(9), heroLevel: n(10) };
}
