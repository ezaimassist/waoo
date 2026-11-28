import { Application, Container, Graphics } from "pixi.js";
import { toScreen, toTile, TILE_H, TILE_W } from "./iso";
import { enterWorld, login, LoginError, type WorldConnection } from "./session";

const MAP_W = 20, MAP_H = 20;
const hud = document.getElementById("hud")!;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const gatewayUrl = new URLSearchParams(location.search).get("ws") ?? `ws://${location.hostname}:8080`;

async function startRenderer() {
  // WebGPU se disponibile, altrimenti fallback automatico su WebGL.
  const app = new Application();
  await app.init({
    resizeTo: window, background: "#101820", antialias: true,
    preference: "webgpu", resolution: Math.min(window.devicePixelRatio, 2), autoDensity: true,
  });
  $("game").appendChild(app.canvas);

  const world = new Container();
  app.stage.addChild(world);
  // Mappa isometrica placeholder (da sostituire con mappe/sprite reali).
  const ground = new Graphics();
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const p = toScreen(x, y);
    ground.poly([p.x, p.y, p.x + TILE_W / 2, p.y + TILE_H / 2, p.x, p.y + TILE_H, p.x - TILE_W / 2, p.y + TILE_H / 2])
      .fill((x + y) % 2 ? 0x2a4a3a : 0x335a46).stroke({ width: 1, color: 0x1c3328 });
  }
  world.addChild(ground);
  const center = () => world.position.set(app.screen.width / 2, 40);
  center(); app.renderer.on("resize", center);

  app.stage.eventMode = "static"; app.stage.hitArea = app.screen;
  app.stage.on("pointerdown", (e) => {
    const t = toTile(e.global.x - world.x, e.global.y - world.y - TILE_H / 2);
    if (t.x < 0 || t.y < 0 || t.x >= MAP_W || t.y >= MAP_H) return;
    console.debug("tile", t.x, t.y); // TODO: pacchetto di movimento reale (walk)
  });
  return (app.renderer as { name?: string }).name ?? "?";
}

let conn: WorldConnection | undefined;

async function doLogin(user: string, pass: string) {
  const msg = $("msg");
  const say = (t: string, ok = false) => { msg.textContent = t; msg.className = ok ? "ok" : ""; };
  const gw = { url: gatewayUrl };
  say("Login in corso…", true);
  const ns = await login(gw, user, pass);
  const channel = ns.channels[0];
  if (!channel) throw new LoginError("Nessun canale disponibile");
  say(`Connessione a ${channel.name}…`, true);
  const entry = await enterWorld(gw, ns, channel, user, pass);
  conn = entry.connection;
  conn.onClose = () => { hud.textContent += "\nconnessione persa"; };
  $("login").remove();
  const chars = entry.characters.length
    ? entry.characters.map((c) => `  [${c.slot}] ${c.name} lv.${c.level}`).join("\n")
    : "  (nessun personaggio)";
  hud.textContent = `renderer: ${renderer}\naccount: ${ns.accountName} su ${channel.name}\npersonaggi:\n${chars}`;
}

let renderer = "?";
void startRenderer()
  .then((name) => { renderer = name; hud.textContent = `renderer: ${renderer}\naccedi per continuare`; })
  .catch((e) => { hud.textContent = "errore grafica: " + e; });

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $<HTMLButtonElement>("go");
  btn.disabled = true;
  try { await doLogin($<HTMLInputElement>("user").value.trim(), $<HTMLInputElement>("pass").value); }
  catch (err) {
    $("msg").className = "";
    $("msg").textContent = err instanceof Error ? err.message : String(err);
    btn.disabled = false;
  }
});
