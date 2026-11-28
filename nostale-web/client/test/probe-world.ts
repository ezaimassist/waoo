// Sonda manuale (non un test): entra in gioco e stampa i pacchetti ricevuti. Uso: npx tsx test/probe-world.ts
import { startBridge } from "../../gateway/src/bridge";
import { createCharacter, deleteCharacter, enterWorld, login } from "../src/session";

const bridge = await startBridge({ port: 0, targetHost: "127.0.0.1", defaultPort: 4000, allowedPorts: [4000, 1337] });
const gw = { url: `ws://127.0.0.1:${bridge.port}` };
const ns = await login(gw, "test", "test");
const { connection: conn, characters } = await enterWorld(gw, ns, ns.channels[0], "test", "test");
let chars = characters;
if (!chars.length) chars = await createCharacter(conn, { name: "Probe" + Math.floor(Math.random() * 999), slot: 0, gender: 0, hairStyle: 0, hairColor: 1 });
const log: string[] = [];
const orig = conn.dispatch.bind(conn);
conn.dispatch = (raw: string) => { log.push(raw); orig(raw); };
conn.send(`select ${chars[0].slot}`);
await new Promise((r) => setTimeout(r, 1500));
console.log("--- dopo select:", log.length, "pacchetti"); log.splice(0).forEach((l) => console.log("  ", l.slice(0, 160)));
conn.send("game_start");
await new Promise((r) => setTimeout(r, 4000));
console.log("--- dopo game_start:", log.length, "pacchetti"); log.splice(0).forEach((l) => console.log("  ", l.slice(0, 200)));
conn.close(); await bridge.close(); process.exit(0);
