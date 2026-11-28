import net from "node:net";
import type { IncomingMessage } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";

export interface BridgeOptions {
  port: number;
  /** Host TCP del server di gioco (fisso: l'host nei pacchetti NsTeST viene ignorato). */
  targetHost: string;
  /** Porta usata per `ws://gateway/` senza percorso (di norma il login server). */
  defaultPort: number;
  /** Porte TCP raggiungibili con `ws://gateway/tcp/<porta>`. Tutto il resto viene rifiutato. */
  allowedPorts: number[];
  /** Origini consentite (vuoto = tutte, solo per sviluppo). */
  allowedOrigins?: string[];
  /** Max byte/secondo per client (anti-flood). */
  maxBytesPerSec?: number;
}

export function resolveTarget(url: string | undefined, o: Pick<BridgeOptions, "defaultPort" | "allowedPorts">): number | null {
  const path = (url ?? "/").split("?")[0];
  if (path === "/" || path === "") return o.defaultPort;
  const m = /^\/tcp\/(\d{1,5})$/.exec(path);
  if (!m) return null;
  const port = Number(m[1]);
  return o.allowedPorts.includes(port) ? port : null;
}

/** Ponte trasparente WebSocket <-> TCP: i browser non aprono socket TCP grezzi. */
export function startBridge(opts: BridgeOptions): Promise<{ close: () => Promise<void>; port: number }> {
  const maxBps = opts.maxBytesPerSec ?? 256 * 1024;
  const wss = new WebSocketServer({
    port: opts.port,
    verifyClient: ({ origin, req }: { origin: string; req: IncomingMessage }) =>
      (!opts.allowedOrigins?.length || (origin !== undefined && opts.allowedOrigins.includes(origin))) &&
      resolveTarget(req.url, opts) !== null,
  });

  wss.on("connection", (ws: WebSocket, req: IncomingMessage) => {
    const targetPort = resolveTarget(req.url, opts)!;
    const tcp = net.connect(targetPort, opts.targetHost);
    tcp.setNoDelay(true);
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
