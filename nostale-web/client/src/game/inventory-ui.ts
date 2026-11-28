import { POCKETS, pkt, type ItemInfo, type ShopEntry, type Slot } from "./items";

const CSS = `
.gwin{position:fixed;z-index:7;background:#13202ced;border:1px solid #3b5a70;border-radius:12px;color:#e8f1f7;font:13px Arial,sans-serif;box-shadow:0 8px 30px #0008;width:min(340px,calc(100vw - 20px))}
.gwin header{display:flex;justify-content:space-between;align-items:center;padding:8px 12px;font-weight:700;border-bottom:1px solid #2a4152}
.gwin header button,.gtabs button,.gact button{font:inherit;border:1px solid #3b5a70;background:#1c3040;color:#e8f1f7;border-radius:8px;padding:4px 10px;cursor:pointer}
.gtabs{display:flex;gap:6px;padding:8px 12px 0}.gtabs button.on{background:#2f7d5b;border-color:#2f7d5b}
.ggrid{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;padding:10px 12px}
.gslot{position:relative;aspect-ratio:1;background:#0c1720;border:1px solid #2a4152;border-radius:8px;display:grid;place-items:center;cursor:pointer}
.gslot.sel{outline:2px solid #ffd25a}.gslot img{max-width:90%;max-height:90%;image-rendering:auto}
.gslot b{position:absolute;right:3px;bottom:1px;font-size:11px;text-shadow:0 1px 2px #000}
.ginfo{padding:0 12px 10px;min-height:40px}.gact{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
.gfoot{padding:8px 12px;border-top:1px solid #2a4152;display:flex;justify-content:space-between}
#ginvbtn{position:fixed;right:10px;bottom:10px;z-index:6;font:700 14px Arial,sans-serif;border:0;border-radius:10px;padding:10px 14px;background:#2f7d5b;color:#fff;cursor:pointer}
`;

export class InventoryUI {
  slots = new Map<string, Slot>();
  worn: { eq: number; vnum: number }[] = [];
  gold = 0;
  private tab = 1; private sel: Slot | null = null;
  private inv: HTMLElement; private shop: HTMLElement | null = null;
  private shopNpc = 0; private shopItems: ShopEntry[] = [];

  constructor(private items: Record<string, ItemInfo>, private send: (p: string) => void, private myId: () => number, private toast: (m: string) => void) {
    const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    this.inv = document.createElement("div"); this.inv.className = "gwin"; this.inv.style.cssText = "right:10px;top:10px"; this.inv.hidden = true; document.body.appendChild(this.inv);
    const b = document.createElement("button"); b.id = "ginvbtn"; b.textContent = "Zaino (I)"; b.onclick = () => this.toggle(); document.body.appendChild(b);
    window.addEventListener("keydown", (e) => { if ((e.key === "i" || e.key === "I") && !(document.activeElement instanceof HTMLInputElement)) this.toggle(); });
  }

  private info(vnum: number): ItemInfo { return this.items[vnum] ?? { name: `Oggetto ${vnum}`, icon: vnum, pocket: 1, price: 0, type: 0, sub: 0, eq: 0, lvl: 0 }; }
  private icon(vnum: number) { return `/nos/icons/${this.info(vnum).icon}.png`; }

  setPocket(pocket: number, list: Slot[]) { for (const k of [...this.slots.keys()]) if (k.startsWith(pocket + ":")) this.slots.delete(k); for (const s of list) this.slots.set(`${s.pocket}:${s.slot}`, s); this.render(); }
  update(s: Slot | { pocket: number; slot: number; removed: true }) {
    const k = `${s.pocket}:${s.slot}`;
    if ("removed" in s) this.slots.delete(k); else this.slots.set(k, s);
    if (this.sel && `${this.sel.pocket}:${this.sel.slot}` === k) this.sel = "removed" in s ? null : s;
    this.render();
  }
  setGold(g: number) { this.gold = g; this.render(); this.renderShop(); }
  setWorn(w: { eq: number; vnum: number }[]) { this.worn = w; this.render(); }

  toggle(force?: boolean) { this.inv.hidden = force === undefined ? !this.inv.hidden : !force; this.render(); }

  private render() {
    if (this.inv.hidden) return;
    const list = [...this.slots.values()].filter((s) => s.pocket === this.tab);
    const max = Math.max(24, ...list.map((s) => s.slot + 1));
    const cells: string[] = [];
    for (let i = 0; i < max; i++) {
      const s = list.find((x) => x.slot === i);
      cells.push(s ? `<div class="gslot${this.sel === s ? " sel" : ""}" data-s="${i}" title="${esc(this.info(s.vnum).name)}"><img src="${this.icon(s.vnum)}" alt=""><b>${s.pocket ? s.amount : ""}</b></div>` : `<div class="gslot"></div>`);
    }
    const sel = this.sel; const si = sel ? this.info(sel.vnum) : null;
    const acts: string[] = [];
    if (sel && si) {
      if (sel.pocket === 0) acts.push(`<button data-a="wear">Indossa</button>`); else acts.push(`<button data-a="use">Usa</button>`);
      if (this.shop) acts.push(`<button data-a="sell">Vendi 1 (${Math.floor(si.price / 20) || si.price} oro)</button>`);
    }
    const worn = this.worn.map((w) => `<img src="${this.icon(w.vnum)}" title="${esc(this.info(w.vnum).name)} — clicca per togliere" data-eq="${w.eq}" style="width:30px;cursor:pointer">`).join("");
    this.inv.innerHTML = `<header>Zaino<button data-a="close">✕</button></header>
      <div class="gtabs">${POCKETS.map(([p, n]) => `<button data-t="${p}" class="${p === this.tab ? "on" : ""}">${n}</button>`).join("")}</div>
      <div class="ggrid">${cells.join("")}</div>
      <div class="ginfo">${sel && si ? `<b>${esc(si.name)}</b>${sel.pocket ? ` ×${sel.amount}` : ""}${si.lvl ? ` · liv. ${si.lvl}` : ""}<div class="gact">${acts.join("")}</div>` : "Seleziona un oggetto."}</div>
      <div class="gfoot"><span>Indossati: ${worn || "—"}</span><span>🪙 ${this.gold.toLocaleString("it-IT")}</span></div>`;
    this.inv.querySelectorAll<HTMLElement>("[data-t]").forEach((b) => (b.onclick = () => { this.tab = Number(b.dataset.t); this.sel = null; this.render(); }));
    this.inv.querySelectorAll<HTMLElement>(".gslot[data-s]").forEach((b) => (b.onclick = () => { this.sel = list.find((x) => x.slot === Number(b.dataset.s)) ?? null; this.render(); }));
    this.inv.querySelectorAll<HTMLElement>("[data-eq]").forEach((b) => (b.onclick = () => this.send(pkt.remove(Number(b.dataset.eq)))));
    this.inv.querySelectorAll<HTMLElement>("[data-a]").forEach((b) => (b.onclick = () => {
      const a = b.dataset.a;
      if (a === "close") this.toggle(false);
      else if (a === "use" && sel) this.send(pkt.use(this.myId(), sel.pocket, sel.slot));
      else if (a === "wear" && sel) this.send(pkt.wear(sel.slot));
      else if (a === "sell" && sel) this.send(pkt.sell(sel.pocket, sel.slot, 1));
    }));
  }

  /** Finestra negozio da `n_inv`: compra con `buy`; con il negozio aperto lo zaino permette di vendere. */
  openShop(npcId: number, name: string, items: ShopEntry[]) {
    this.shopNpc = npcId; this.shopItems = items;
    if (!this.shop) { this.shop = document.createElement("div"); this.shop.className = "gwin"; this.shop.style.cssText = "left:10px;top:120px"; document.body.appendChild(this.shop); }
    this.shop.dataset.name = name;
    this.toggle(true); this.renderShop();
  }
  closeShop() { this.shop?.remove(); this.shop = null; this.render(); }
  isShopOpen() { return !!this.shop; }

  private renderShop() {
    if (!this.shop) return;
    const rows = this.shopItems.map((it) => { const i = this.info(it.vnum); const ok = this.gold >= it.price;
      return `<div style="display:flex;align-items:center;gap:8px;padding:4px 12px"><img src="${this.icon(it.vnum)}" style="width:32px;height:32px" alt="">
        <span style="flex:1">${esc(i.name)}<br><small style="color:#9fb4c3">${it.price.toLocaleString("it-IT")} oro${i.lvl ? ` · liv. ${i.lvl}` : ""}</small></span>
        ${it.pocket ? `<input type="number" min="1" max="99" value="1" data-q="${it.slot}" style="width:46px;background:#0c1720;color:#fff;border:1px solid #3b5a70;border-radius:6px;padding:3px">` : ""}
        <button data-b="${it.slot}" ${ok ? "" : "disabled"} style="font:inherit;border:0;border-radius:8px;padding:5px 10px;background:${ok ? "#2f7d5b" : "#3a4650"};color:#fff;cursor:${ok ? "pointer" : "default"}">Compra</button></div>`; }).join("");
    this.shop.innerHTML = `<header>${esc(this.shop.dataset.name ?? "Negozio")}<button data-a="close">✕</button></header><div style="max-height:min(420px,60vh);overflow:auto;padding:6px 0">${rows}</div>
      <div class="gfoot"><span>Seleziona un oggetto nello zaino per venderlo</span><span>🪙 ${this.gold.toLocaleString("it-IT")}</span></div>`;
    this.shop.querySelector<HTMLElement>("[data-a=close]")!.onclick = () => this.closeShop();
    this.shop.querySelectorAll<HTMLElement>("[data-b]").forEach((b) => (b.onclick = () => {
      const slot = Number(b.dataset.b); const q = this.shop!.querySelector<HTMLInputElement>(`[data-q="${slot}"]`);
      const amount = Math.max(1, Math.min(99, Number(q?.value ?? 1) || 1));
      const it = this.shopItems.find((x) => x.slot === slot)!;
      if (it.price * amount > this.gold) { this.toast("Oro insufficiente"); return; }
      this.send(pkt.buy(this.shopNpc, slot, amount));
    }));
  }
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
