import test from "node:test";
import assert from "node:assert/strict";
import { buildNoS0575, parseClist, parseFailc, parseNsTeST } from "../src/protocol/packets";

// Risposta reale catturata da NosCore (account "test", un canale).
const REAL = "NsTeST  0 test 1 0 " + "-99 0 ".repeat(58) + "-99 0 152541822 127.0.0.1:1337:1:0.1.S1-NosCore -1:-1:-1:10000.10000.1";

test("NsTeST reale: sessione e canali", () => {
  const ns = parseNsTeST(REAL)!;
  assert.equal(ns.sessionId, 152541822);
  assert.equal(ns.accountName, "test");
  assert.deepEqual(ns.channels, [{ host: "127.0.0.1", port: 1337, color: 1, worldId: 0, channelId: 1, name: "S1-NosCore" }]);
});

test("NsTeST: più canali, terminatore ignorato", () => {
  const ns = parseNsTeST("NsTeST  0 a 2 1 0 77 h:1337:1:0.1.S1 h:1338:2:0.2.S1 -1:-1:-1:10000.10000.1")!;
  assert.equal(ns.sessionId, 77);
  assert.deepEqual(ns.channels.map((c) => c.port), [1337, 1338]);
});

test("failc: messaggi di errore", () => {
  assert.equal(parseFailc("failc 5")?.message, "Account o password errati");
  assert.equal(parseFailc("failc 4")?.code, 4);
  assert.equal(parseFailc("NsTeST x"), null);
});

test("NoS0575: campi nell'ordine del server", () => {
  const t = buildNoS0575({ username: "u", passwordHash: "ab", clientId: "G" }).split(" ");
  assert.deepEqual(t.slice(0, 6), ["NoS0575", "0", "u", "AB", "G", "00564F36"]);
  assert.equal(t.length, 10);
});

test("clist: campi principali", () => {
  const c = parseClist("clist 0 Pippo 0 1 2 3 0 4 55 6 -1.-1 0 0 0 0 0 -1.-1 0 0")!;
  assert.deepEqual(c, { slot: 0, name: "Pippo", gender: 1, hairStyle: 2, hairColor: 3, class: 4, level: 55, heroLevel: 6 });
});
