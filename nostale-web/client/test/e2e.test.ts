import test from "node:test";
import assert from "node:assert/strict";
import { startBridge } from "../../gateway/src/bridge";
import { createCharacter, deleteCharacter, enterWorld, login, LoginError, validateCharacterName } from "../src/session";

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

run("crea, duplica ed elimina un personaggio", async (t) => {
  const bridge = await startBridge({ port: 0, targetHost: "127.0.0.1", defaultPort: 4000, allowedPorts: [4000, 1337] });
  t.after(() => bridge.close());
  const gw = { url: `ws://127.0.0.1:${bridge.port}` };
  const ns = await login(gw, "test", "test");
  const { connection: conn, characters } = await enterWorld(gw, ns, ns.channels[0], "test", "test");
  t.after(() => conn.close());

  const slot = [0, 1, 2, 3].find((s) => !characters.some((c) => c.slot === s));
  assert.notEqual(slot, undefined, "nessuno slot libero: elimina un personaggio dell'account di test");
  const name = "Tst" + Math.random().toString(36).slice(2, 9);

  const after = await createCharacter(conn, { name, slot: slot!, gender: 1, hairStyle: 2, hairColor: 5 });
  const mine = after.find((c) => c.name === name);
  assert.ok(mine, "il personaggio compare nella lista aggiornata");
  assert.deepEqual([mine.slot, mine.gender, mine.hairStyle, mine.hairColor, mine.class, mine.level], [slot, 1, 2, 5, 0, 1]);

  // stesso nome in un altro slot libero -> rifiutato dal server
  const other = [0, 1, 2, 3].find((s) => s !== slot && !after.some((c) => c.slot === s));
  if (other !== undefined) {
    await assert.rejects(createCharacter(conn, { name, slot: other, gender: 0, hairStyle: 0, hairColor: 0 }), /già in uso/);
  }

  await assert.rejects(deleteCharacter(conn, slot!, "password-sbagliata"), /Password errata/);
  const final = await deleteCharacter(conn, slot!, "test");
  assert.ok(!final.some((c) => c.name === name), "il personaggio è stato eliminato");
});

run("nome troppo corto: errore locale, nessun pacchetto", async () => {
  assert.equal(validateCharacterName("ab"), "Il nome deve avere da 3 a 15 caratteri");
  assert.equal(validateCharacterName("a b c"), "Il nome contiene caratteri non consentiti");
  assert.equal(validateCharacterName("Pippo"), null);
});
