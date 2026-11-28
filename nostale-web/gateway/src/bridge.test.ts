import test from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { WebSocket } from "ws";
import { startBridge } from "./bridge.js";

// Verifica solo il ponte: i byte WS arrivano al TCP e viceversa (echo TCP minimale, non un server di gioco).
test("il ponte inoltra i byte in entrambe le direzioni", async (t) => {
  const echo = net.createServer((s) => s.pipe(s));
  await new Promise<void>((r) => echo.listen(0, r));
  t.after(() => { echo.close(); });
  const bridge = await startBridge({ port: 0, targetHost: "127.0.0.1", targetPort: (echo.address() as net.AddressInfo).port });
  const ws = new WebSocket(`ws://127.0.0.1:${bridge.port}`);
  const got = new Promise<Buffer>((r) => ws.once("message", (d: Buffer) => r(d)));
  await new Promise((r) => ws.on("open", r));
  ws.send(Buffer.from([1, 2, 0xff, 3]));
  assert.deepEqual([...(await got)], [1, 2, 0xff, 3]);
  ws.close();
  await bridge.close();
});
