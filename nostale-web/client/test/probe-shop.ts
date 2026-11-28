// Sonda manuale: parla con un NPC commerciante, compra, vende e guarda l'inventario. Uso: npx tsx test/probe-shop.ts
import { startBridge } from "../../gateway/src/bridge";
import { enterWorld, login } from "../src/session";
const bridge = await startBridge({ port: 0, targetHost: "127.0.0.1", defaultPort: 4000, allowedPorts: [4000, 1337] });
const gw = { url: `ws://127.0.0.1:${bridge.port}` };
const ns = await login(gw, "test", "test");
const { connection: conn, characters } = await enterWorld(gw, ns, ns.channels[0], "test", "test");
const log: string[] = []; const npcs: string[] = []; let me = [0, 0];
const orig = conn.dispatch.bind(conn);
conn.dispatch = (raw) => { const t = raw.split(" ");
  if (t[0] === "in" && t[1] === "2") npcs.push(raw.slice(0, 80));
  if (t[0] === "at") me = [+t[3], +t[4]];
  if (["n_inv", "npc_req", "inv", "ivn", "gold", "msg", "msgi", "infoi", "s_memo", "say", "sayi", "shop_end", "eq", "equip"].includes(t[0])) log.push(raw.slice(0, 200));
  orig(raw); };
conn.send(`select ${characters[0].slot}`); await new Promise((r) => setTimeout(r, 800)); conn.send("game_start"); await new Promise((r) => setTimeout(r, 2500));
console.log("NPC:", npcs.join(" | "), "io", me);
log.length = 0;
// avvicinati a Malcolm (85,111)
let [x, y] = me;
while (Math.max(Math.abs(85 - x), Math.abs(111 - y)) > 1) { x += Math.sign(84 - x); y += Math.sign(111 - y); conn.send(`walk ${x} ${y} ${((x + y) % 3) % 2} 11`); await new Promise((r) => setTimeout(r, 260)); }
const malcolm = npcs[0].split(" ")[3];
conn.send(`npc_req 2 ${malcolm}`); await new Promise((r) => setTimeout(r, 1200));
console.log("--- npc_req:\n " + log.splice(0).join("\n "));
conn.send(`buy 2 ${malcolm} 0 3`); await new Promise((r) => setTimeout(r, 1200));
console.log("--- buy slot0 x3:\n " + log.splice(0).join("\n "));
conn.send(`buy 2 ${malcolm} 5 2`); await new Promise((r) => setTimeout(r, 1200));
console.log("--- buy slot5 x2:\n " + log.splice(0).join("\n "));
conn.send("sell 2 1 0 0 1"); await new Promise((r) => setTimeout(r, 1200)); console.log("--- sell pocket1 slot0 x1:\n " + log.splice(0).join("\n "));
conn.close(); await bridge.close(); process.exit(0);
