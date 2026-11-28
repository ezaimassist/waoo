// Sonda manuale: due giocatori nella stessa mappa si vedono? Uso: npx tsx test/probe-two.ts
import { startBridge } from "../../gateway/src/bridge";
import { createCharacter, enterWorld, login } from "../src/session";
import { parseIn } from "../src/game/protocol";
const bridge = await startBridge({ port: 0, targetHost: "127.0.0.1", defaultPort: 4000, allowedPorts: [4000, 1337] });
const gw = { url: `ws://127.0.0.1:${bridge.port}` };
async function enter(user: string, pass: string, look: { gender: number; hairStyle: number; hairColor: number }) {
  const ns = await login(gw, user, pass);
  const { connection: conn, characters } = await enterWorld(gw, ns, ns.channels[0], user, pass);
  let chars = characters;
  if (!chars.length) chars = await createCharacter(conn, { name: "Gm" + Math.floor(Math.random() * 9999), slot: 0, ...look });
  const seen: string[] = [];
  const orig = conn.dispatch.bind(conn);
  conn.dispatch = (raw) => { if (raw.startsWith("in 1 ") || raw.startsWith("say 1") || raw.startsWith("mv 1")) seen.push(raw.slice(0, 140)); orig(raw); };
  conn.send(`select ${chars[0].slot}`); await new Promise((r) => setTimeout(r, 800)); conn.send("game_start");
  return { conn, seen, name: chars[0].name };
}
const a = await enter("test", "test", { gender: 0, hairStyle: 0, hairColor: 1 });
await new Promise((r) => setTimeout(r, 2000));
const b = await enter("admin", "test", { gender: 1, hairStyle: 1, hairColor: 8 });
await new Promise((r) => setTimeout(r, 2500));
b.conn.send("say ciao da admin"); b.conn.send("walk 81 115 " + (((81 + 115) % 3) % 2) + " 11");
await new Promise((r) => setTimeout(r, 1500));
console.log("A vede:", a.seen.join("\n        "));
console.log("B vede:", b.seen.join("\n        "));
const pa = a.seen.find((l) => l.startsWith("in 1")); if (pa) console.log("parse:", JSON.stringify(parseIn(pa.split(" "))));
a.conn.close(); b.conn.close(); await bridge.close(); process.exit(0);
