import net from "node:net";
import { WebSocketServer, type WebSocket } from "ws";

export interface BridgeOptions {
  port: number;
  /** Host/port TCP del server di gioco a cui inoltrare i byte. */
  targetHost: string;
  targetPort: number;
  /** Origini consentite (vuoto = tutte, solo per sviluppo). */
  allowedOrigins?: string[];
  /** Max byte/secondo per client (anti-flood). */
  maxBytesPerSec?: number;
}

/** Ponte trasparente WebSocket <-> TCP: i browser non aprono socket TCP grezzi. */
export function startBridge(opts: BridgeOptions): Promise<{ close: () => Promise<void>; port: number }> {
  const maxBps = opts.maxBytesPerSec ?? 256 * 1024;
  const wss = new WebSocketServer({
    port: opts.port,
    verifyClient: ({ origin }: { origin: string }) =>
      !opts.allowedOrigins?.length || (origin !== undefined && opts.allowedOrigins.includes(origin)),
  });

  wss.on("connection", (ws: WebSocket) => {
    const tcp = net.connect(opts.targetPort, opts.targetHost);
    let windowStart = Date.now();
    let windowBytes = 0;

    ws.on("message", (data: Buffer) => {
      const now = Date.now();
      if (now - windowStart > 1000) { windowStart = now; windowBytes = 0; }
      windowBytes += data.length;
      if (windowBytes > maxBps) { ws.close(1008, "rate limit"); tcp.destroy(); return; }
      tcp.write(data);
    });
    tcp.on("data", (chunk) => { if (ws.readyState === ws.OPEN) ws.send(chunk, { binary: true }); });
    const shutdown = () => { tcp.destroy(); if (ws.readyState <= ws.OPEN) ws.close(); };
    ws.on("close", shutdown);
    ws.on("error", shutdown);
    tcp.on("close", shutdown);
    tcp.on("error", shutdown);
  });

  return new Promise((resolve) => {
    wss.on("listening", () => {
      const addr = wss.address();
      resolve({
        port: typeof addr === "object" && addr ? addr.port : opts.port,
        close: () => new Promise<void>((r) => { wss.clients.forEach((c) => c.terminate()); wss.close(() => r()); }),
      });
    });
  });
}
