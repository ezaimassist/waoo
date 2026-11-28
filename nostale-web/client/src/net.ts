import { PlainCodec, type Codec } from "./protocol";

type Handler = (args: string[]) => void;

export class Net {
  private ws?: WebSocket;
  private handlers = new Map<string, Handler>();
  constructor(private url: string, private codec: Codec = new PlainCodec()) {}

  on(cmd: string, h: Handler) { this.handlers.set(cmd, h); }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.url);
      ws.binaryType = "arraybuffer";
      ws.onopen = () => resolve();
      ws.onerror = () => reject(new Error("connessione fallita"));
      ws.onmessage = (e) => {
        for (const p of this.codec.feed(new Uint8Array(e.data as ArrayBuffer))) {
          const [cmd, ...args] = p.split(" ");
          this.handlers.get(cmd)?.(args);
        }
      };
      this.ws = ws;
    });
  }

  send(packet: string) { this.ws?.send(this.codec.encode(packet)); }
}
