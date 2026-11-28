// Strumento di sviluppo: proxy TCP che registra in chiaro il traffico world tra un client e NosCore.
// Uso: npx tsx test/world-sniffer.ts <porta ascolto> <porta world> <file log>
import net from "node:net";
import { appendFileSync } from "node:fs";
import { WorldDecoder } from "../src/protocol/world";

const [listenPort, worldPort, logFile] = [Number(process.argv[2] ?? 1339), Number(process.argv[3] ?? 1337), process.argv[4] ?? "world-sniff.log"];
const log = (s: string) => appendFileSync(logFile, `${new Date().toISOString().slice(11, 23)} ${s}\n`);

/** Decifratura lato server dei pacchetti client (porta fedele di NosCore.Networking WorldDecoder). */
class ClientStream {
  private session = 0; private buf: number[] = [];
  feed(chunk: Buffer): string[] {
    for (const b of chunk) this.buf.push(b);
    const out: string[] = [];
    if (!this.session) {
      const end = this.buf.indexOf(0x0e); if (end < 0) return out;
      let t = "";
      for (let i = 1; i < end; i++) {
        let first = this.buf[i] - 0xf; const second = (first & 0xf0) >> 4; first -= first & 0xf0;
        for (const v of [second, first]) t += v <= 1 ? " " : v === 2 ? "-" : v === 3 ? "." : String.fromCharCode(v + 0x2c);
      }
      out.push(`[sessione] ${t.trim()}`); this.session = Number(t.trim().split(" ")[1] ?? t.trim()); this.buf = this.buf.slice(end + 1);
    }
    const key = (this.session + 0x40) & 0xff, kind = (this.session >> 6) & 3;
    const plain = this.buf.map((c) => [(c - key), (c + key), ((c - key) & 0xff) ^ 0xc3, ((c + key) & 0xff) ^ 0xc3][kind] & 0xff);
    let start = 0;
    for (let i = 0; i < plain.length; i++) if (plain[i] === 0xff) {
      const p = plain.slice(start, i); const bytes: number[] = [];
      // porting di DecryptPrivate (NosCore.Networking): blocchi "grezzi" (len <= 0x7A, byte ^ 0xFF) o compressi a nibble
      const table = [" ", "-", ".", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "n"];
      for (let count = 0; count < p.length; count++) {
        if (p[count] <= 0x7a) { const len = p[count]; for (let k = 0; k < len; k++) { count++; bytes.push((p[count] ?? 0) ^ 0xff); } }
        else {
          const len = p[count] & 0x7f;
          for (let k = 0; k < len; k++) {
            count++; const b = p[count] ?? 0; const hi = (b & 0xf0) >> 4, lo = b & 0x0f;
            if (hi !== 0 && hi !== 0xf) { bytes.push(table[hi - 1].charCodeAt(0)); k++; }
            if (lo !== 0 && lo !== 0xf) bytes.push(table[lo - 1].charCodeAt(0));
          }
        }
      }
      out.push(Buffer.from(bytes).toString("latin1")); start = i + 1;
    }
    this.buf = this.buf.slice(start);
    return out;
  }
}

net.createServer((cli) => {
  const srv = net.connect(worldPort, "127.0.0.1"); const dec = new WorldDecoder(); const cs = new ClientStream();
  log("--- nuova connessione");
  cli.on("data", (d) => { srv.write(d); for (const p of cs.feed(d)) log("C> " + p.slice(0, 160)); });
  srv.on("data", (d) => { cli.write(d); for (const p of dec.feed(new Uint8Array(d))) log("S> " + p.slice(0, 160)); });
  const end = () => { cli.destroy(); srv.destroy(); log("--- chiusa"); };
  cli.on("close", end); srv.on("close", end); cli.on("error", end); srv.on("error", end);
}).listen(listenPort, "127.0.0.1", () => console.log(`sniffer ${listenPort} -> ${worldPort}`));
