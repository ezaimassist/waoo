import test from "node:test";
import assert from "node:assert/strict";
import { startBridge } from "../../gateway/src/bridge";
import { enterWorld, login, LoginError } from "../src/session";

// Richiede un NosCore reale in esecuzione (login :4000, world :1337) con gli account di default.
// Uso: NOSCORE_E2E=1 npm -w client test
const run = process.env.NOSCORE_E2E ? test : test.skip;

run("login + world contro NosCore reale", async (t) => {
  const bridge = await startBridge({ port: 0, targetHost: "127.0.0.1", defaultPort: 4000, allowedPorts: [4000, 1337] });
  t.after(() => bridge.close());
  const gw = { url: `ws://127.0.0.1:${bridge.port}` };

  const ns = await login(gw, "test", "test");
  assert.equal(ns.accountName, "test");
  assert.ok(ns.sessionId > 0);
  assert.ok(ns.channels.length >= 1);

  const w = await enterWorld(gw, ns, ns.channels[0], "test", "test");
  assert.ok(Array.isArray(w.characters)); // account di test senza personaggi: lista vuota ma valida
  w.connection.close();
});

run("password errata: LoginError", async (t) => {
  const bridge = await startBridge({ port: 0, targetHost: "127.0.0.1", defaultPort: 4000, allowedPorts: [4000] });
  t.after(() => bridge.close());
  await assert.rejects(login({ url: `ws://127.0.0.1:${bridge.port}` }, "test", "sbagliata"),
    (e: unknown) => e instanceof LoginError && e.code === 5);
});
