import { Container, Graphics, Matrix, Sprite, Text, TilingSprite, type Application } from "pixi.js";
import type { GameAssets } from "../game/assets";
import type { Grid } from "../game/path";
import type { InEntity, VisualType } from "../game/protocol";
import { buildCharacter, frame, type NosAssets } from "./assets";
import type { MobFrame } from "../game/assets";

export const TW = 48, TH = 24, F = 24; // cella iso 48x24; F = lato della cella nello spazio piatto del terreno

export const toScreen = (x: number, y: number) => ({ x: (x - y) * (TW / 2), y: (x + y) * (TH / 2) });
export const toCell = (sx: number, sy: number) => ({ x: (sx / (TW / 2) + sy / (TH / 2)) / 2, y: (sy / (TH / 2) - sx / (TW / 2)) / 2 });

interface Ent { e: InEntity; node: Container; body: Container; hpBar?: Graphics; anim?: { frames: MobFrame[]; sprite: Sprite; i: number; t: number }; fromX: number; fromY: number; toX: number; toY: number; t: number; ms: number; x: number; y: number }

export class GameScene {
  root = new Container();
  private world = new Container();
  private ents = new Map<string, Ent>();
  private floaters: { t: Text; life: number }[] = [];
  me?: Ent;
  onCell: (x: number, y: number) => void = () => {};
  onEntity: (type: VisualType, id: number) => void = () => {};

  constructor(private app: Application, private a: NosAssets, private g: GameAssets, readonly grid: Grid) {
    this.root.addChild(this.world);
    // Terreno: texture reale tiled nello spazio piatto, poi proiettata in isometrica con una sola matrice.
    const flat = new Container();
    flat.setFromMatrix(new Matrix(TW / 2 / F, TH / 2 / F, -TW / 2 / F, TH / 2 / F, 0, 0));
    const tile = new TilingSprite({ texture: g.ground, width: grid.w * F, height: grid.h * F });
    tile.tileScale.set((F * 3) / 128); flat.addChild(tile);
    const blocked = new Graphics();
    for (let y = 0; y < grid.h; y++) for (let x = 0; x < grid.w; x++) if (grid.cells[y * grid.w + x] !== 0) blocked.rect(x * F, y * F, F, F);
    blocked.fill({ color: 0x14202c, alpha: 0.82 });
    flat.addChild(blocked);
    this.world.addChild(flat);
    this.layer.sortableChildren = true; this.world.addChild(this.layer);

    this.root.eventMode = "static"; this.root.hitArea = app.screen;
    this.root.on("pointertap", (ev) => {
      const p = this.world.toLocal(ev.global);
      const c = toCell(p.x, p.y);
      // un mostro/NPC sotto il puntatore ha la precedenza: hit-test in pixel sul corpo (sopra i piedi)
      let best: Ent | null = null, bd = 38;
      for (const en of this.ents.values()) {
        if (en === this.me || en.e.type === 1) continue;
        const d = Math.hypot(p.x - en.node.x, p.y - (en.node.y - 28));
        if (d < bd) { bd = d; best = en; }
      }
      if (best) this.onEntity(best.e.type, best.e.id); else this.onCell(Math.floor(c.x), Math.floor(c.y));
    });
    app.ticker.add(this.tick);
  }
  private layer = new Container();

  destroy() { this.app.ticker.remove(this.tick); this.root.destroy({ children: true }); }

  /** Aggiunge o aggiorna un'entità. */
  upsert(e: InEntity, isMe = false) {
    const key = `${e.type}:${e.id}`;
    let en = this.ents.get(key);
    if (!en) {
      const node = new Container(); const body = new Container(); node.addChild(body);
      en = { e, node, body, fromX: e.x, fromY: e.y, toX: e.x, toY: e.y, t: 1, ms: 1, x: e.x, y: e.y };
      this.ents.set(key, en); this.layer.addChild(node);
      this.draw(en);
      const info = e.type === 3 || e.type === 2 ? this.g.monsters[e.vnum] : undefined;
      const label = new Text({ text: e.type === 1 ? e.name : info?.name || e.name, style: { fontFamily: "Arial", fontSize: 12, fill: e.type === 1 ? 0xfff2a8 : 0xffffff, stroke: { color: 0x101820, width: 3 }, fontWeight: "bold" } });
      label.anchor.set(0.5, 1); label.position.set(0, e.type === 1 ? -92 : -64); node.addChild(label);
    } else { en.e = e; this.draw(en); }
    this.place(en, e.x, e.y);
    if (isMe) this.me = en;
    return en;
  }

  private draw(en: Ent) {
    const e = en.e;
    en.body.removeChildren();
    if (e.type === 1) {
      const ch = buildCharacter(this.a, e.look ?? { gender: 0, hairStyle: 0, hairColor: 1 });
      en.body.addChild(ch);
    } else {
      // mostri e NPC: skin da monster.dat, 8 direzioni, frame animati caricati su richiesta
      const skin = this.g.monsters[e.vnum]?.skin ?? -1;
      const dir = ((e.dir % 8) + 8) % 8;
      const apply = (frames: MobFrame[] | null | undefined) => {
        if (!frames || !frames.length || en.node.destroyed) return;
        const s = new Sprite(frames[0].tex); s.position.set(-frames[0].ax, -frames[0].ay);
        en.body.removeChildren(); en.body.addChild(s);
        en.anim = { frames, sprite: s, i: 0, t: Math.random() * 500 };
      };
      const cached = this.g.mobFramesCached(skin, dir);
      if (cached !== undefined) apply(cached); else void this.g.mobFrames(skin, dir).then(apply);
    }
  }

  private place(en: Ent, x: number, y: number) {
    en.x = x; en.y = y; en.fromX = x; en.fromY = y; en.toX = x; en.toY = y; en.t = 1;
    const p = toScreen(x + 0.5, y + 0.5); en.node.position.set(p.x, p.y); en.node.zIndex = p.y;
  }

  remove(type: VisualType, id: number) {
    const key = `${type}:${id}`; const en = this.ents.get(key);
    if (!en) return; en.node.destroy({ children: true }); this.ents.delete(key);
    if (this.me === en) this.me = undefined;
  }

  /** Muove un'entità con interpolazione; `flip` guarda a sinistra/destra sullo schermo. */
  moveTo(type: VisualType, id: number, x: number, y: number, ms: number) {
    const en = this.ents.get(`${type}:${id}`); if (!en) return;
    en.fromX = en.x; en.fromY = en.y; en.toX = x; en.toY = y; en.t = 0; en.ms = Math.max(ms, 1);
    const dx = (x - en.x) - (y - en.y);
    if (type === 1 && dx !== 0) en.body.scale.x = dx < 0 ? -1 : 1;
  }

  snap(type: VisualType, id: number, x: number, y: number) { const en = this.ents.get(`${type}:${id}`); if (en) this.place(en, x, y); }
  has(type: VisualType, id: number) { return this.ents.has(`${type}:${id}`); }
  pos(type: VisualType, id: number) { const en = this.ents.get(`${type}:${id}`); return en ? { x: en.toX, y: en.toY } : null; }

  setHp(type: VisualType, id: number, hp: number) {
    const en = this.ents.get(`${type}:${id}`); if (!en || type === 1) return;
    if (!en.hpBar) { en.hpBar = new Graphics(); en.hpBar.position.set(-20, -58); en.node.addChild(en.hpBar); }
    en.hpBar.clear().rect(0, 0, 40, 5).fill(0x2a1a1a).rect(0, 0, 40 * Math.max(0, Math.min(100, hp)) / 100, 5).fill(hp > 50 ? 0x57d36b : hp > 25 ? 0xe3c24f : 0xe35a4f);
  }

  floatText(type: VisualType, id: number, text: string, color = 0xffd25a) {
    const en = this.ents.get(`${type}:${id}`); if (!en) return;
    const t = new Text({ text, style: { fontFamily: "Arial", fontSize: 18, fill: color, fontWeight: "bold", stroke: { color: 0x101820, width: 4 } } });
    t.anchor.set(0.5); t.position.set(en.node.x, en.node.y - 80); t.zIndex = 1e9; this.layer.addChild(t);
    this.floaters.push({ t, life: 0 });
  }

  private tick = (tk: { deltaMS: number }) => {
    for (const en of this.ents.values()) {
      if (en.t < 1) {
        en.t = Math.min(1, en.t + tk.deltaMS / en.ms);
        en.x = en.fromX + (en.toX - en.fromX) * en.t; en.y = en.fromY + (en.toY - en.fromY) * en.t;
        const p = toScreen(en.x + 0.5, en.y + 0.5); en.node.position.set(p.x, p.y); en.node.zIndex = p.y;
      }
    }
    for (const en of this.ents.values()) {
      const an = en.anim; if (!an || an.frames.length < 2) continue;
      an.t += tk.deltaMS; if (an.t < 140) continue; an.t = 0;
      an.i = (an.i + 1) % an.frames.length; const f = an.frames[an.i];
      an.sprite.texture = f.tex; an.sprite.position.set(-f.ax, -f.ay);
    }
    for (const f of this.floaters) { f.life += tk.deltaMS; f.t.y -= tk.deltaMS * 0.04; f.t.alpha = Math.max(0, 1 - f.life / 1100); }
    this.floaters = this.floaters.filter((f) => { if (f.life > 1100) { f.t.destroy(); return false; } return true; });
    if (this.me) { // camera sul personaggio
      const sw = this.app.screen.width, sh = this.app.screen.height;
      this.world.position.set(sw / 2 - this.me.node.x * this.world.scale.x, sh / 2 - (this.me.node.y - 30) * this.world.scale.y);
    }
  };

  setZoom(z: number) { this.world.scale.set(z); }

  /** Portale (pacchetto gp): alone luminoso dell'interfaccia originale + nome della destinazione. */
  addPortal(x: number, y: number, label: string) {
    const node = new Container(); const p = toScreen(x + 0.5, y + 0.5); node.position.set(p.x, p.y); node.zIndex = p.y - 1;
    const glow = new Sprite(frame(this.a.create, 317, 386, 146, 66)); glow.anchor.set(0.5); glow.scale.set(0.55, 0.5); glow.tint = 0x9fd8ff; node.addChild(glow);
    const t = new Text({ text: label, style: { fontFamily: "Arial", fontSize: 12, fill: 0x9fe8ff, fontWeight: "bold", stroke: { color: 0x101820, width: 3 } } });
    t.anchor.set(0.5, 1); t.position.set(0, -14); node.addChild(t);
    this.layer.addChild(node);
    let tt = 0; const pulse = (tk: { deltaMS: number }) => { if (glow.destroyed) { this.app.ticker.remove(pulse); return; } tt += tk.deltaMS; glow.alpha = 0.7 + 0.3 * Math.sin(tt / 300); };
    this.app.ticker.add(pulse);
  }

  /** Solo debug/test: posizione a schermo di ogni entità. */
  debugEntities() {
    return [...this.ents.values()].map((en) => { const g = this.world.toGlobal({ x: en.node.x, y: en.node.y - 20 }); return { type: en.e.type, id: en.e.id, x: en.x, y: en.y, sx: g.x, sy: g.y, name: en.e.name }; });
  }
}
