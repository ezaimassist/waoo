import type { Application, Container } from "pixi.js";
import { GameScene } from "../scenes/game";
import type { NosAssets } from "../scenes/assets";
import type { WorldConnection } from "../session";
import { loadGameAssets, loadMapGrid, type GameAssets } from "./assets";
import { findPath, walkable, type Grid } from "./path";
import * as P from "./protocol";
import { InventoryUI } from "./inventory-ui";
import { parseEquip, parseInv, parseIvn, parseNInv, pkt } from "./items";

const STYLE = `
#ghud{position:fixed;left:10px;top:10px;z-index:5;font:600 13px Arial,sans-serif;color:#fff;text-shadow:0 1px 3px #000;pointer-events:none;width:230px}
#ghud .bar{height:12px;border-radius:6px;background:#1b2733;margin:4px 0;overflow:hidden;border:1px solid #0008}
#ghud .bar>i{display:block;height:100%;transition:width .2s}
#gchat{position:fixed;left:10px;bottom:10px;z-index:5;width:min(460px,calc(100vw - 20px));font:13px Arial,sans-serif}
#glog{max-height:140px;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;color:#fff;text-shadow:0 1px 3px #000;margin-bottom:4px;pointer-events:none}
#glog div{padding:1px 0}
#gdead{position:fixed;inset:0;z-index:6;display:grid;place-items:center;background:#300a0acc;color:#fff;font:700 20px Arial,sans-serif;text-align:center}
#gdead button{margin-top:14px;font:600 16px Arial,sans-serif;padding:12px 18px;border-radius:10px;border:0;background:#2f7d5b;color:#fff;cursor:pointer}
#gin{width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid #36505f;background:#0e1a26cc;color:#fff;font:inherit}
`;

export class GameController {
  private scene?: GameScene;
  private ga?: GameAssets;
  private grid?: Grid;
  private mapId = -1;
  private me = { id: 0, name: "?", gender: 0, hairStyle: 0, hairColor: 1, speed: 11, x: 0, y: 0, hp: 0, hpMax: 1, mp: 0, mpMax: 1, level: 1, xp: 0, xpMax: 1 };
  private names = new Map<number, string>();
  private portals: { x: number; y: number; mapId: number }[] = [];
  private inv?: InventoryUI;
  private npcVnum = new Map<number, number>();
  private chain: Promise<void> = Promise.resolve();
  private moveToken = 0;
  private target: { type: P.VisualType; id: number } | null = null;
  private lastAttack = 0;
  private dbg: (m: string) => void = () => {};
  private hud!: HTMLElement; private log!: HTMLElement;

  constructor(private app: Application, private conn: WorldConnection, private assets: NosAssets, private setView: (root: Container) => void, private toast: (m: string) => void) {}

  /** Entra in gioco con lo slot scelto: select -> OK -> game_start, poi gestisce i pacchetti del mondo. */
  async start(slot: number) {
    this.ga = await loadGameAssets();
    if (location.search.includes("debug")) {
      const io: string[] = [];
      const send = this.conn.send.bind(this.conn); this.conn.send = (t: string) => { io.push(">" + t.slice(0, 60)); send(t); };
      const disp = this.conn.dispatch.bind(this.conn); this.conn.dispatch = (r: string) => { if (/^(su|cancel|out|st|mv 1|tp|in 3)/.test(r)) io.push("<" + r.slice(0, 60)); disp(r); };
      this.dbg = (m) => io.push("#" + m);
      (window as unknown as { __nos: unknown }).__nos = { ents: () => this.scene?.debugEntities(), me: () => ({ ...this.me, mapId: this.mapId, portals: this.portals.length }), io: () => io.slice(-40), walk: (x: number, y: number) => this.walkTo(x, y), talk: (id: number) => this.talkTo(id), inv: () => ({ gold: this.inv?.gold, slots: [...(this.inv?.slots.values() ?? [])], worn: this.inv?.worn, shop: this.inv?.isShopOpen() }) };
    }
    this.buildHud();
    this.inv = new InventoryUI(this.ga.items, (p) => this.conn.send(p), () => this.me.id, this.toast);
    const reg = (h: string, f: (t: string[]) => void | Promise<void>) => this.conn.on(h, (_a, raw) => { const t = raw.split(" "); this.chain = this.chain.then(() => f(t)).catch((e) => console.error(h, e)); });
    reg("c_info", (t) => { const c = P.parseCInfo(t); Object.assign(this.me, { id: c.id, name: c.name, gender: c.gender, hairStyle: c.hairStyle, hairColor: c.hairColor }); });
    reg("cond", (t) => { const c = P.parseCond(t); if (c.type === 1 && c.id === this.me.id && c.speed) this.me.speed = c.speed; });
    reg("stat", (t) => { Object.assign(this.me, P.parseStat(t)); this.updateHud(); });
    reg("lev", (t) => { const l = P.parseLev(t); if (l.level > this.me.level && this.me.level > 0 && this.mapId >= 0) this.addLog(`Livello ${l.level}!`); Object.assign(this.me, l); this.updateHud(); });
    reg("st", (t) => { const s = P.parseSt(t);
      if (s.type === 1 && s.id === this.me.id) { Object.assign(this.me, { hp: s.hp, mp: s.mp, hpMax: s.hpMax, mpMax: s.mpMax }); this.updateHud(); }
      else this.scene?.setHp(s.type, s.id, s.hpPct); });
    reg("cancel", () => { this.target = null; });
    reg("die", (t) => { if (+t[1] === 1 && +t[2] === this.me.id) this.showDeath(); });
    reg("revive", (t) => { if (+t[1] === 1 && +t[2] === this.me.id) document.getElementById("gdead")?.remove(); });
    reg("at", async (t) => this.onAt(P.parseAt(t)));
    reg("in", (t) => { const e = P.parseIn(t); if (!e || !this.scene) return; if (e.type === 1) this.names.set(e.id, e.name); if (e.type === 2) this.npcVnum.set(e.id, e.vnum); this.scene.upsert(e); if (e.type !== 1) this.scene.setHp(e.type, e.id, e.hp); });
    reg("out", (t) => { const o = P.parseOut(t); this.scene?.remove(o.type, o.id); if (this.target?.id === o.id && this.target.type === o.type) this.target = null; });
    reg("mv", (t) => { const m = P.parseMv(t); if (m.type === 1 && m.id === this.me.id) return; const from = this.scene?.pos(m.type, m.id); const d = from ? Math.max(Math.abs(m.x - from.x), Math.abs(m.y - from.y)) : 1; this.scene?.moveTo(m.type, m.id, m.x, m.y, (2500 / Math.max(m.speed, 1)) * Math.max(d, 1)); });
    reg("tp", (t) => { const p = P.parseTp(t); this.scene?.snap(p.type, p.id, p.x, p.y); if (p.type === 1 && p.id === this.me.id) { this.me.x = p.x; this.me.y = p.y; this.moveToken++; } });
    reg("su", (t) => this.onSu(P.parseSu(t)));
    reg("say", (t) => { const s = P.parseSay(t); const who = s.type === 1 ? (s.id === this.me.id ? this.me.name : this.names.get(s.id) ?? `#${s.id}`) : "";
      this.addLog(who ? `${who}: ${s.text}` : s.text); });
    reg("sayi", () => {});
    reg("inv", (t) => this.inv?.setPocket(+t[1], parseInv(t)));
    reg("ivn", (t) => this.inv?.update(parseIvn(t)));
    reg("gold", (t) => this.inv?.setGold(+t[1]));
    reg("equip", (t) => this.inv?.setWorn(parseEquip(t)));
    reg("n_inv", (t) => { const n = parseNInv(t); const vnum = this.npcVnum.get(n.npcId);
      this.inv?.openShop(n.npcId, (vnum !== undefined && this.ga!.monsters[vnum]?.name) || "Negozio", n.items); });
    reg("s_memoi", () => this.toast("Questo oggetto non si può vendere"));
    reg("gp", (t) => { const x = +t[1], y = +t[2], mapId = +t[3]; if (t[6] === "1") return;
      this.portals.push({ x, y, mapId }); this.scene?.addPortal(x, y, `→ ${this.ga!.mapNames[mapId] || "Mappa " + mapId}`); });

    const ok = new Promise<void>((res, rej) => { const off = this.conn.on("OK", () => { off(); res(); }); setTimeout(() => rej(new Error("il server non ha confermato la selezione")), 8000); });
    this.conn.send(`select ${slot}`);
    await ok;
    this.conn.send("game_start");
  }

  private async onAt(a: ReturnType<typeof P.parseAt>) {
    Object.assign(this.me, { x: a.x, y: a.y });
    if (a.mapId !== this.mapId || !this.scene) {
      const grid = await loadMapGrid(a.mapId);
      if (!grid) { this.toast(`Mappa ${a.mapId} non disponibile nel client`); return; }
      this.scene?.destroy();
      this.mapId = a.mapId; this.grid = grid; this.portals = []; this.target = null; this.moveToken++;
      this.toast(this.ga!.mapNames[a.mapId] || `Mappa ${a.mapId}`);
      this.scene = new GameScene(this.app, this.assets, this.ga!, grid);
      this.scene.setZoom(1.5);
      this.scene.onCell = (x, y) => { this.target = null; void this.walkTo(x, y); };
      this.scene.onEntity = (type, id) => { if (type === 2) { this.target = null; void this.talkTo(id); } else { this.target = { type, id }; void this.attackLoop(); } };
      this.setView(this.scene.root);
    }
    this.names.set(this.me.id, this.me.name);
    this.scene.upsert({ type: 1, id: this.me.id, x: a.x, y: a.y, dir: a.dir, name: this.me.name, vnum: 0, hp: 100, look: { gender: this.me.gender, hairStyle: this.me.hairStyle, hairColor: this.me.hairColor } }, true);
    this.updateHud();
  }

  private onSu(s: ReturnType<typeof P.parseSu>) {
    if (!this.scene) return;
    if (s.targetType === 3) this.scene.setHp(3, s.targetId, s.hp);
    if (s.damage > 0 || s.hit !== 0) this.scene.floatText(s.targetType, s.targetId, s.damage > 0 ? String(s.damage) : "MISS", s.targetType === 1 ? 0xff7a6e : 0xffd25a);
    if (!s.alive && s.targetType === 3) {
      this.scene.remove(3, s.targetId);
      if (this.target?.id === s.targetId) this.target = null;
      if (s.attackerType === 1 && s.attackerId === this.me.id) this.addLog("Mostro sconfitto!");
    }
    if (!s.alive && s.targetType === 1 && s.targetId === this.me.id) this.addLog("Sei stato sconfitto…");
  }

  // ---- movimento: un `walk` per cella, come il client originale (NosCore valida velocità, distanza e checksum) ----
  private stepMs() { return 2500 / Math.max(this.me.speed, 1); }
  private sendWalk(x: number, y: number) { this.conn.send(`walk ${x} ${y} ${((x + y) % 3) % 2} ${this.me.speed}`); }

  private async walkTo(tx: number, ty: number) {
    if (!this.grid || !this.scene) return;
    if (this.inv?.isShopOpen()) this.inv.closeShop();
    const token = ++this.moveToken;
    const path = findPath(this.grid, this.me.x, this.me.y, tx, ty);
    if (!path) { this.toast("Non puoi andare lì"); return; }
    for (const [x, y] of path) {
      if (token !== this.moveToken) return;
      this.sendWalk(x, y);
      this.scene.moveTo(1, this.me.id, x, y, this.stepMs());
      this.me.x = x; this.me.y = y;
      await new Promise((r) => setTimeout(r, this.stepMs()));
    }
    if (token === this.moveToken) this.tryPortal();
  }

  /** NPC: avvicinati (NosCore accetta la richiesta solo a breve distanza) e invia npc_req; il server apre dialogo o negozio. */
  private async talkTo(npcId: number) {
    if (!this.scene || !this.grid) return;
    const p = this.scene.pos(2, npcId); if (!p) return;
    const token = ++this.moveToken;
    const path = findPath(this.grid, this.me.x, this.me.y, p.x, p.y + 1) ?? findPath(this.grid, this.me.x, this.me.y, p.x + 1, p.y);
    for (const [x, y] of path ?? []) {
      if (token !== this.moveToken) return;
      if (Math.max(Math.abs(p.x - this.me.x), Math.abs(p.y - this.me.y)) <= 1) break;
      this.sendWalk(x, y); this.scene.moveTo(1, this.me.id, x, y, this.stepMs()); this.me.x = x; this.me.y = y;
      await new Promise((r) => setTimeout(r, this.stepMs()));
    }
    if (token === this.moveToken) this.conn.send(pkt.npcReq(npcId));
  }

  /** Se sei sopra un portale, chiedi al server di attraversarlo (preq), come il client originale. */
  private tryPortal() {
    if (this.portals.some((p) => Math.max(Math.abs(p.x - this.me.x), Math.abs(p.y - this.me.y)) <= 1)) this.conn.send("preq");
  }

  // ---- attacco base (skill 0 = attacco primario): avvicinati e colpisci ----
  private async attackLoop() {
    const token = ++this.moveToken;
    this.dbg(`attacco a ${this.target?.type}:${this.target?.id}`);
    while (token === this.moveToken && this.target && this.scene && this.grid) {
      const tp = this.scene.pos(this.target.type, this.target.id);
      if (!tp) { this.dbg("bersaglio sparito"); this.target = null; return; }
      const dist = Math.max(Math.abs(tp.x - this.me.x), Math.abs(tp.y - this.me.y));
      this.dbg(`atk me=${this.me.x},${this.me.y} t=${tp.x},${tp.y} d=${dist}`);
      if (dist <= 1) {
        if (Date.now() - this.lastAttack > 900) { this.lastAttack = Date.now(); this.conn.send(`u_s 0 ${this.target.type} ${this.target.id}`); }
        await new Promise((r) => setTimeout(r, 120));
      } else {
        const path = findPath(this.grid, this.me.x, this.me.y, Math.round(tp.x), Math.round(tp.y));
        const step = path && path.length > 1 ? path[0] : null;
        if (!step) { this.dbg(`nessun passo (path ${path ? path.length : "null"})`); await new Promise((r) => setTimeout(r, 200)); continue; }
        this.sendWalk(step[0], step[1]); this.scene.moveTo(1, this.me.id, step[0], step[1], this.stepMs());
        this.me.x = step[0]; this.me.y = step[1];
        await new Promise((r) => setTimeout(r, this.stepMs()));
      }
    }
    this.dbg(`fine attacco token=${token === this.moveToken} target=${!!this.target}`);
  }

  /** Morte: come nel client originale si sceglie come rinascere; qui al punto di salvataggio (revival 1). */
  private showDeath() {
    if (document.getElementById("gdead")) return;
    this.target = null; this.moveToken++;
    const d = document.createElement("div"); d.id = "gdead";
    d.innerHTML = `<div>Sei stato sconfitto<br><button id="grev">Rinasci al punto di salvataggio</button></div>`;
    document.body.appendChild(d);
    d.querySelector("button")!.addEventListener("click", () => { this.conn.send("revival 1"); setTimeout(() => d.remove(), 3000); });
  }

  // ---- HUD e chat ----
  private buildHud() {
    const st = document.createElement("style"); st.textContent = STYLE; document.head.appendChild(st);
    this.hud = document.createElement("div"); this.hud.id = "ghud"; document.body.appendChild(this.hud);
    const chat = document.createElement("div"); chat.id = "gchat";
    chat.innerHTML = `<div id="glog"></div><input id="gin" placeholder="Premi Invio per scrivere…" maxlength="120" autocomplete="off">`;
    document.body.appendChild(chat);
    this.log = chat.querySelector("#glog")!;
    const input = chat.querySelector<HTMLInputElement>("#gin")!;
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { const m = input.value.trim(); if (m) { this.conn.send(`say ${m}`); this.addLog(`${this.me.name}: ${m}`); } input.value = ""; input.blur(); } e.stopPropagation(); });
    window.addEventListener("keydown", (e) => { if (e.key === "Enter" && document.activeElement !== input) { e.preventDefault(); input.focus(); } });
    this.addLog("Benvenuto! Clicca per muoverti o su un mostro per attaccarlo. Invio = chat.");
  }
  private updateHud() {
    const m = this.me, pct = (a: number, b: number) => Math.max(0, Math.min(100, (a / Math.max(b, 1)) * 100));
    this.hud.innerHTML = `${m.name} — Lv.${m.level}<div class="bar"><i style="width:${pct(m.hp, m.hpMax)}%;background:#e04b4b"></i></div>HP ${m.hp}/${m.hpMax}<div class="bar"><i style="width:${pct(m.mp, m.mpMax)}%;background:#4b8be0"></i></div>MP ${m.mp}/${m.mpMax}<div class="bar"><i style="width:${pct(m.xp, m.xpMax)}%;background:#e0c34b"></i></div>XP ${m.xp}/${m.xpMax}`;
  }
  private addLog(text: string) { const d = document.createElement("div"); d.textContent = text; this.log.appendChild(d); while (this.log.children.length > 7) this.log.firstChild!.remove(); }
}
