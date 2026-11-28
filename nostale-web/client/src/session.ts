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
  private handlers = new Map<string, (args: string[], raw: string) => void>();
  onClose: () => void = () => {};

  constructor(private sock: Socket, private session: number, private region: Region, firstKeepAlive: number) {
    this.ka = firstKeepAlive;
  }

  /** Invia un pacchetto di testo; il contatore keepalive (obbligatorio per il server) avanza da solo. */
  send(text: string) {
    this.ka = this.ka >= 0xfffe ? 0 : this.ka + 1;
    this.sock.send(encryptWorldPacket(`${this.ka} ${text}`, this.session, this.region));
  }

  on(header: string, h: (args: string[], raw: string) => void) { this.handlers.set(header, h); }
  dispatch(raw: string) { const [h, ...a] = raw.split(" "); this.handlers.get(h)?.(a, raw); }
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
