import { Application, Container, Graphics } from "pixi.js";
import { toScreen, toTile, TILE_H, TILE_W } from "./iso";
import { createCharacter, deleteCharacter, enterWorld, login, LoginError, validateCharacterName, type WorldConnection } from "./session";
import type { CharacterEntry } from "./protocol/packets";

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

const HAIR_COLORS: [number, string][] = [[0, "Viola scuro"], [1, "Giallo"], [2, "Blu"], [3, "Viola"], [4, "Arancione"], [5, "Marrone"], [6, "Verde"], [7, "Grigio scuro"], [8, "Azzurro"], [9, "Rosa"], [15, "Nero"], [99, "Bianco"]];
$("ccolor").innerHTML = HAIR_COLORS.map(([v, n]) => `<option value="${v}">${n}</option>`).join("");

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
let session: { user: string; pass: string; account: string; channel: string; chars: CharacterEntry[] } | undefined;

function showHud() {
  if (!session) return;
  const chars = session.chars.length ? session.chars.map((c) => `  [${c.slot}] ${c.name} lv.${c.level}`).join("\n") : "  (nessun personaggio)";
  hud.textContent = `renderer: ${renderer}\naccount: ${session.account} su ${session.channel}\npersonaggi:\n${chars}`;
}

function renderChars() {
  if (!session) return;
  const list = $("charlist");
  list.innerHTML = session.chars.length
    ? session.chars.map((c) => `<div class="char"><span>${esc(c.name)} · lv.${c.level}</span><button class="secondary" data-del="${c.slot}">Elimina</button></div>`).join("")
    : "<div>Nessun personaggio: creane uno.</div>";
  const full = session.chars.length >= 4;
  $("newchar").hidden = full;
  showHud();
}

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
  session = { user, pass, account: ns.accountName, channel: channel.name, chars: entry.characters };
  $("login").remove();
  $("chars").hidden = false;
  renderChars();
}

$("newchar").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!conn || !session) return;
  const msg = $("cmsg"), btn = $<HTMLButtonElement>("cgo");
  const name = $<HTMLInputElement>("cname").value.trim();
  const bad = validateCharacterName(name);
  if (bad) { msg.textContent = bad; return; }
  const slot = [0, 1, 2, 3].find((s) => !session!.chars.some((c) => c.slot === s));
  if (slot === undefined) { msg.textContent = "Slot esauriti"; return; }
  btn.disabled = true; msg.textContent = "";
  try {
    session.chars = await createCharacter(conn, {
      name, slot,
      gender: Number($<HTMLSelectElement>("cgender").value),
      hairStyle: Number($<HTMLSelectElement>("chair").value),
      hairColor: Number($<HTMLSelectElement>("ccolor").value),
    });
    $<HTMLInputElement>("cname").value = "";
    renderChars();
  } catch (err) { msg.textContent = err instanceof Error ? err.message : String(err); }
  finally { btn.disabled = false; }
});

$("charlist").addEventListener("click", async (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-del]");
  if (!btn || !conn || !session) return;
  const slot = Number(btn.dataset.del);
  const c = session.chars.find((x) => x.slot === slot);
  if (!c || !confirm(`Eliminare ${c.name}?`)) return;
  try { session.chars = await deleteCharacter(conn, slot, session.pass); renderChars(); }
  catch (err) { $("cmsg").textContent = err instanceof Error ? err.message : String(err); }
});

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
