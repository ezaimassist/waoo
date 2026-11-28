import { Socket } from "./net";
import { encodeLoginPacket, LoginDecoder } from "./protocol/login";
import { encryptWorldPacket, sessionPacket, WorldDecoder } from "./protocol/world";
import { buildNoS0575, parseClist, parseFailc, parseNsTeST, type CharacterEntry, type ChannelInfo, type NsTeST } from "./protocol/packets";
import { sha512Hex } from "./protocol/sha512";
import { Region } from "./protocol/text";

export interface GatewayConfig {
  /** Base del gateway, es. ws://localhost:8080 (senza slash finale). */
  url: string;
  region?: Region;
}

export class LoginError extends Error {
  constructor(message: string, readonly code?: number) { super(message); }
}

function waitFor<T>(sock: Socket, feed: (b: Uint8Array) => T | undefined, ms: number, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new LoginError(`timeout in attesa di ${what}`)), ms);
    sock.onBytes = (b) => {
      try {
        const r = feed(b);
        if (r !== undefined) { clearTimeout(timer); resolve(r); }
      } catch (e) { clearTimeout(timer); reject(e); }
    };
    sock.onClose = () => { clearTimeout(timer); reject(new LoginError(`connessione chiusa in attesa di ${what}`)); };
  });
}

/** Login server: invia NoS0575 e restituisce sessione + elenco canali (NsTeST). */
export async function login(gw: GatewayConfig, username: string, password: string, timeoutMs = 8000): Promise<NsTeST> {
  const region = gw.region ?? Region.EN;
  const sock = await Socket.connect(gw.url + "/", timeoutMs);
  try {
    const dec = new LoginDecoder(region);
    const reply = waitFor(sock, (b) => {
      for (const p of dec.feed(b)) {
        const fail = parseFailc(p);
        if (fail) throw new LoginError(fail.message, fail.code);
        const ns = parseNsTeST(p);
        if (ns) return ns;
      }
      return undefined;
    }, timeoutMs, "la risposta del login server");
    sock.send(encodeLoginPacket(buildNoS0575({ username, passwordHash: await sha512Hex(password), region }), region));
    return await reply;
  } finally {
    sock.close();
  }
}

export class WorldConnection {
  private ka: number;
  private handlers = new Map<string, Set<(args: string[], raw: string) => void>>();
  onClose: () => void = () => {};

  constructor(private sock: Socket, private session: number, private region: Region, firstKeepAlive: number) {
    this.ka = firstKeepAlive;
  }

  /** Invia un pacchetto di testo; il contatore keepalive (obbligatorio per il server) avanza da solo. */
  send(text: string) {
    this.ka = this.ka >= 0xfffe ? 0 : this.ka + 1;
    this.sock.send(encryptWorldPacket(`${this.ka} ${text}`, this.session, this.region));
  }

  /** Registra un handler per un header; restituisce la funzione che lo rimuove. */
  on(header: string, h: (args: string[], raw: string) => void): () => void {
    let set = this.handlers.get(header);
    if (!set) this.handlers.set(header, (set = new Set()));
    set.add(h);
    return () => { set!.delete(h); };
  }
  dispatch(raw: string) { const [h, ...a] = raw.split(" "); this.handlers.get(h)?.forEach((fn) => fn(a, raw)); }
  close() { this.sock.close(); }
}

export interface WorldEntry { connection: WorldConnection; characters: CharacterEntry[] }

/** World server: sessione + nome + password, poi attende la lista personaggi (clist_start ... clist_end). */
export async function enterWorld(gw: GatewayConfig, ns: NsTeST, channel: ChannelInfo, username: string, password: string,
  timeoutMs = 8000): Promise<WorldEntry> {
  const region = gw.region ?? Region.EN;
  const sock = await Socket.connect(`${gw.url}/tcp/${channel.port}`, timeoutMs);
  const dec = new WorldDecoder(region);
  const first = (Math.random() * 0x8000) | 0;
  const characters: CharacterEntry[] = [];
  const conn = new WorldConnection(sock, ns.sessionId, region, first);
  let listing = false;
  try {
    const done = waitFor(sock, (b) => {
      for (const p of dec.feed(b)) {
        const h = p.split(" ")[0];
        if (h === "clist_start") listing = true;
        else if (h === "clist") { const c = parseClist(p); if (c) characters.push(c); }
        else if (h === "clist_end" && listing) return true;
      }
      return undefined;
    }, timeoutMs, "la lista personaggi");
    // 1) pacchetto di sessione, 2) nome account, 3) password: il server li ricompone in EntryPoint.
    sock.send(sessionPacket(`${first} ${ns.sessionId}`));
    conn.send(username);
    conn.send(password);
    await done;
  } catch (e) { sock.close(); throw e; }
  // Da qui in poi i pacchetti arrivano alla connessione.
  sock.onBytes = (b) => { for (const p of dec.feed(b)) conn.dispatch(p); };
  sock.onClose = () => conn.onClose();
  return { connection: conn, characters };
}

export interface NewCharacter { name: string; slot: number; gender: number; hairStyle: number; hairColor: number }

/** Messaggi `infoi` del server (Game18NConstString) rilevanti per la schermata personaggi. */
const INFO: Record<number, string> = { 213: "Creazione del personaggio fallita", 358: "Nome non valido", 875: "Nome già in uso" };
// Stessi caratteri accettati dal server (NameRules): ASCII stampabile senza spazi, latino esteso, CJK, thai.
const NAME_RE = /^[!-~\u00a1-\u00ac\u00ae-\u00ff\u4e00-\u9fa5\u0e01-\u0e3a\u0e3f-\u0e5b.]*$/;

export function validateCharacterName(name: string): string | null {
  if (name.length < 3 || name.length > 15) return "Il nome deve avere da 3 a 15 caratteri";
  if (!NAME_RE.test(name)) return "Il nome contiene caratteri non consentiti";
  return null;
}

/** Raccoglie una lista personaggi completa (clist_start ... clist_end) e la restituisce. */
function collectList(conn: WorldConnection): { stop: () => void; done: Promise<CharacterEntry[]> } {
  const chars: CharacterEntry[] = [];
  let off: Array<() => void> = [];
  const done = new Promise<CharacterEntry[]>((resolve) => {
    off.push(conn.on("clist_start", () => { chars.length = 0; }));
    off.push(conn.on("clist", (_a, raw) => { const c = parseClist(raw); if (c) chars.push(c); }));
    off.push(conn.on("clist_end", () => resolve([...chars])));
  });
  return { stop: () => { off.forEach((f) => f()); off = []; }, done };
}

function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout in attesa di ${what}`)), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

/**
 * Char_NEW (classe Avventuriero; le altre classi usano Char_NEW_JOB, non ancora supportato).
 * Il server risponde `success` + lista aggiornata, oppure `infoi <codice>` in caso di errore.
 */
export async function createCharacter(conn: WorldConnection, c: NewCharacter, timeoutMs = 8000): Promise<CharacterEntry[]> {
  const bad = validateCharacterName(c.name);
  if (bad) throw new Error(bad);
  if (c.slot < 0 || c.slot > 3) throw new Error("Slot non valido (0-3)");
  const list = collectList(conn);
  let offInfo = () => {};
  const failed = new Promise<never>((_, reject) => {
    offInfo = conn.on("infoi", ([id]) => reject(new Error(INFO[Number(id)] ?? `Creazione rifiutata (${id})`)));
  });
  try {
    conn.send(`Char_NEW ${c.name} ${c.slot} ${c.gender} ${c.hairStyle} ${c.hairColor}`);
    return await withTimeout(Promise.race([list.done, failed]), timeoutMs, "la creazione del personaggio");
  } finally { offInfo(); list.stop(); }
}

/** Char_DEL: il server vuole la password in chiaro (o il nome account) e rimanda la lista. */
export async function deleteCharacter(conn: WorldConnection, slot: number, password: string, timeoutMs = 8000): Promise<CharacterEntry[]> {
  const list = collectList(conn);
  let offInfo = () => {};
  const failed = new Promise<never>((_, reject) => { offInfo = conn.on("infoi", () => reject(new Error("Password errata"))); });
  try {
    conn.send(`Char_DEL ${slot} ${password}`);
    return await withTimeout(Promise.race([list.done, failed]), timeoutMs, "l'eliminazione del personaggio");
  } finally { offInfo(); list.stop(); }
}
