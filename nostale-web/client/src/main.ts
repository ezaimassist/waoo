import { Application, Container } from "pixi.js";
import { createCharacter, deleteCharacter, enterWorld, login, LoginError, validateCharacterName, type WorldConnection } from "./session";
import type { CharacterEntry } from "./protocol/packets";
import { loadAssets, type NosAssets } from "./scenes/assets";
import { charCreateScene, charSelectScene, DESIGN_H, DESIGN_W } from "./scenes/charscreens";
import { GameController } from "./game/controller";

const hud = document.getElementById("hud")!;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const gatewayUrl = new URLSearchParams(location.search).get("ws") ?? `ws://${location.hostname}:8080`;

let app: Application;
let view: Container; // scena corrente, scalata nella finestra (design 1024x640)
let renderer = "?";
let conn: WorldConnection | undefined;
let assets: NosAssets | undefined;
let inGame = false;

function fit() {
  if (!view || inGame) return;
  const s = Math.min(app.screen.width / DESIGN_W, app.screen.height / DESIGN_H);
  view.scale.set(s);
  view.position.set((app.screen.width - DESIGN_W * s) / 2, (app.screen.height - DESIGN_H * s) / 2);
  placeInput();
}

let inputAt: { x: number; y: number } | null = null;
function placeInput() {
  const input = $<HTMLInputElement>("cname");
  if (!inputAt || !view) { input.hidden = true; return; }
  const r = app.canvas.getBoundingClientRect();
  const sx = r.width / app.screen.width;
  input.style.left = `${r.left + (view.x + inputAt.x * view.scale.x) * sx}px`;
  input.style.top = `${r.top + (view.y + inputAt.y * view.scale.y) * sx}px`;
  input.hidden = false;
}

/** Scena di gioco: a schermo intero, senza ridimensionamento del design 1024x640. */
function setGameView(root: Container) {
  if (view && view.parent) { app.stage.removeChild(view); if (!view.destroyed) view.destroy({ children: true }); }
  inGame = true; inputAt = null; placeInput();
  view = root; app.stage.addChild(view);
}

function setScene(root: Container, inputPos: { x: number; y: number } | null = null) {
  if (view) { app.stage.removeChild(view); view.destroy({ children: true }); }
  view = root; app.stage.addChild(view); inputAt = inputPos; fit();
}

let toastTimer: number | undefined;
function toast(msg: string) {
  const t = $("toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => { t.hidden = true; }, 4500);
}

async function startRenderer() {
  // WebGPU se disponibile, altrimenti fallback automatico su WebGL.
  app = new Application();
  await app.init({ resizeTo: window, background: "#0b1420", antialias: true, preference: "webgpu", resolution: Math.min(window.devicePixelRatio, 2), autoDensity: true });
  $("game").appendChild(app.canvas);
  app.renderer.on("resize", fit);
  renderer = (app.renderer as { name?: string }).name ?? "?";
  hud.textContent = `renderer: ${renderer}`;
}

interface Session { user: string; pass: string; account: string; channel: string; chars: CharacterEntry[] }
let session: Session | undefined;

function showSelect(selected = 0) {
  if (!session || !assets) return;
  setScene(charSelectScene(assets, session.chars, session.channel, {
    onCreate: (slot) => showCreate(slot),
    onDelete: async (slot) => {
      const c = session!.chars.find((x) => x.slot === slot);
      if (!c || !confirm(`Eliminare ${c.name}?`)) return;
      try { session!.chars = await deleteCharacter(conn!, slot, session!.pass); showSelect(slot); }
      catch (e) { toast(e instanceof Error ? e.message : String(e)); }
    },
    onStart: async (slot) => {
      try {
        const gc = new GameController(app, conn!, assets!, setGameView, toast);
        await gc.start(slot);
      } catch (e) { inGame = false; toast(e instanceof Error ? e.message : String(e)); }
    },
  }, selected));
}

function showCreate(slot: number) {
  if (!assets || !conn || !session) return;
  const input = $<HTMLInputElement>("cname"); input.value = "";
  const scene = charCreateScene(assets, {
    onCancel: () => { inputAt = null; placeInput(); showSelect(slot); },
    onCreate: async (look) => {
      const name = input.value.trim();
      const bad = validateCharacterName(name);
      if (bad) { toast(bad); return; }
      scene.setBusy(true);
      try {
        session!.chars = await createCharacter(conn!, { name, slot, ...look });
        inputAt = null; placeInput(); showSelect(slot);
      } catch (e) { toast(e instanceof Error ? e.message : String(e)); scene.setBusy(false); }
    },
  });
  setScene(scene.root, scene.nameAt);
}

async function doLogin(user: string, pass: string) {
  const say = (t: string) => { $("msg").textContent = t; $("msg").className = "ok"; };
  const gw = { url: gatewayUrl };
  say("Login in corso…");
  const ns = await login(gw, user, pass);
  const channel = ns.channels[0];
  if (!channel) throw new LoginError("Nessun canale disponibile");
  say(`Connessione a ${channel.name}…`);
  const entry = await enterWorld(gw, ns, channel, user, pass);
  conn = entry.connection;
  conn.onClose = () => toast("Connessione persa");
  session = { user, pass, account: ns.accountName, channel: channel.name, chars: entry.characters };
  say("Caricamento risorse…");
  assets = await loadAssets();
  $("login").remove();
  hud.hidden = true;
  showSelect(0);
}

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

startRenderer().catch((e) => { hud.textContent = "errore grafica: " + e; });
