// Sonda manuale: combatte un mostro e stampa i pacchetti di combattimento. Uso: npx tsx test/probe-fight.ts
import { startBridge } from "../../gateway/src/bridge";
import { enterWorld, login } from "../src/session";
const bridge = await startBridge({ port: 0, targetHost: "127.0.0.1", defaultPort: 4000, allowedPorts: [4000, 1337] });
const gw = { url: `ws://127.0.0.1:${bridge.port}` };
const ns = await login(gw, "test", "test");
const { connection: conn, characters } = await enterWorld(gw, ns, ns.channels[0], "test", "test");
const log: string[] = []; const mobs = new Map<number, [number, number]>(); let me = [0, 0]; let myId = 0;
const orig = conn.dispatch.bind(conn);
conn.dispatch = (raw) => { const t = raw.split(" ");
  if (t[0] === "in" && t[1] === "3") mobs.set(+t[3], [+t[4], +t[5]]);
  if (t[0] === "mv" && t[1] === "3") mobs.set(+t[2], [+t[3], +t[4]]);
  if (t[0] === "at") { myId = +t[1]; me = [+t[3], +t[4]]; }
  if (["su", "out", "st", "die", "revive", "lev", "msg", "msgi", "sayi", "infoi", "cancel", "eff", "in"].includes(t[0]) && !(t[0]==="in"&&log.length<0)) log.push(raw.slice(0, 150));
  orig(raw); };
conn.send(`select ${characters[0].slot}`); await new Promise((r) => setTimeout(r, 800)); conn.send("game_start"); await new Promise((r) => setTimeout(r, 2500));
log.length = 0;
const [tid, [tx, ty]] = [...mobs].sort((a, b) => Math.hypot(a[1][0] - me[0], a[1][1] - me[1]) - Math.hypot(b[1][0] - me[0], b[1][1] - me[1]))[0];
console.log("io", me, "bersaglio", tid, tx, ty);
for (let i = 0; i < 25; i++) {
  const [mx, my] = mobs.get(tid) ?? [tx, ty];
  const d = Math.max(Math.abs(mx - me[0]), Math.abs(my - me[1]));
  if (d > 1) { const nx = me[0] + Math.sign(mx - me[0]), ny = me[1] + Math.sign(my - me[1]); conn.send(`walk ${nx} ${ny} ${((nx + ny) % 3) % 2} 11`); me = [nx, ny]; }
  else conn.send(`u_s 0 3 ${tid}`);
  await new Promise((r) => setTimeout(r, 1000));
}
console.log(log.filter((l) => !l.startsWith("in 3") || l.includes(" " + tid + " ")).slice(0, 40).join("\n"));
conn.close(); await bridge.close(); process.exit(0);
