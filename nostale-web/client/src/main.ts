import { Application, Container, Graphics } from "pixi.js";
import { Net } from "./net";
import { toScreen, toTile, TILE_H, TILE_W } from "./iso";

const MAP_W = 20, MAP_H = 20;
const hud = document.getElementById("hud")!;

async function main() {
  // WebGPU se disponibile, altrimenti fallback automatico su WebGL.
  const app = new Application();
  await app.init({
    resizeTo: window, background: "#101820", antialias: true,
    preference: "webgpu", resolution: Math.min(window.devicePixelRatio, 2), autoDensity: true,
  });
  document.getElementById("game")!.appendChild(app.canvas);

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

  // Rete: WebSocket -> gateway -> emulatore reale.
  // TODO: registrare gli handler dei pacchetti reali (net.on) quando è scelto l'emulatore.
  const url = new URLSearchParams(location.search).get("ws") ?? `ws://${location.hostname}:8080`;
  const net = new Net(url);
  let online = false;
  try { await net.connect(); online = true; } catch { /* resta offline: nessun server raggiungibile */ }

  app.stage.eventMode = "static"; app.stage.hitArea = app.screen;
  app.stage.on("pointerdown", (e) => {
    const t = toTile(e.global.x - world.x, e.global.y - world.y - TILE_H / 2);
    if (t.x < 0 || t.y < 0 || t.x >= MAP_W || t.y >= MAP_H) return;
    console.debug("tile", t.x, t.y); // TODO: inviare il pacchetto di movimento reale
  });

  const name = (app.renderer as { name?: string }).name ?? "?";
  hud.textContent = `renderer: ${name}\nrete: ${online ? "connesso al gateway" : "gateway non raggiungibile"}`;
}
main().catch((e) => { hud.textContent = "errore: " + e; });
