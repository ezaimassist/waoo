/** Trasporto grezzo: un WebSocket verso il gateway che inoltra i byte al server TCP. */
export class Socket {
  private ws!: WebSocket;
  onBytes: (b: Uint8Array) => void = () => {};
  onClose: () => void = () => {};

  static connect(url: string, timeoutMs = 8000): Promise<Socket> {
    return new Promise((resolve, reject) => {
      const s = new Socket();
      const ws = new WebSocket(url);
      ws.binaryType = "arraybuffer";
      const timer = setTimeout(() => { ws.close(); reject(new Error("timeout di connessione")); }, timeoutMs);
      ws.onopen = () => { clearTimeout(timer); resolve(s); };
      ws.onerror = () => { clearTimeout(timer); reject(new Error("connessione al gateway fallita")); };
      ws.onmessage = (e) => s.onBytes(new Uint8Array(e.data as ArrayBuffer));
      ws.onclose = () => s.onClose();
      s.ws = ws;
    });
  }

  send(b: Uint8Array) { this.ws.send(b); }
  close() { this.ws.close(); }
}
